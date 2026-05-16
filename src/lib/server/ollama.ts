import { readFileSync, writeFileSync, existsSync } from 'fs';
import { join } from 'path';
import { DATA_DIR } from '$lib/server/paths';

const SETTINGS_FILE = join(DATA_DIR, 'settings.json');

export interface AppSettings {
	ollamaUrl: string;
	ollamaModel: string;
	aiEnabled: boolean;
	confidenceThreshold: number;
	pdfPassword: string;
}

const DEFAULTS: AppSettings = {
	ollamaUrl: 'http://localhost:11434',
	ollamaModel: 'llama3.2',
	aiEnabled: false,
	confidenceThreshold: 0.8,
	pdfPassword: ''
};

export function loadSettings(): AppSettings {
	if (!existsSync(SETTINGS_FILE)) {
		writeFileSync(SETTINGS_FILE, JSON.stringify(DEFAULTS, null, 2));
		return { ...DEFAULTS };
	}
	try {
		const saved = JSON.parse(readFileSync(SETTINGS_FILE, 'utf-8'));
		return { ...DEFAULTS, ...saved };
	} catch {
		return { ...DEFAULTS };
	}
}

export function saveSettings(settings: Partial<AppSettings>): AppSettings {
	const current = loadSettings();
	const merged = { ...current, ...settings };
	writeFileSync(SETTINGS_FILE, JSON.stringify(merged, null, 2));
	return merged;
}

export interface AIClassification {
	payee: string;
	account: string;
	confidence: number;
}

export async function isAvailable(url?: string): Promise<boolean> {
	const settings = loadSettings();
	try {
		const res = await fetch(`${url || settings.ollamaUrl}/api/tags`, {
			signal: AbortSignal.timeout(3000)
		});
		return res.ok;
	} catch {
		return false;
	}
}

export async function listModels(url?: string): Promise<string[]> {
	const settings = loadSettings();
	try {
		const res = await fetch(`${url || settings.ollamaUrl}/api/tags`);
		const data = await res.json();
		return (data.models || []).map((m: any) => m.name);
	} catch {
		return [];
	}
}

export async function classifyTransactions(
	payees: string[],
	accounts: string[],
	opts?: { url?: string; model?: string }
): Promise<AIClassification[]> {
	if (payees.length === 0 || accounts.length === 0) return [];

	const settings = loadSettings();
	const url = opts?.url || settings.ollamaUrl;
	const model = opts?.model || settings.ollamaModel;

	const expenseAccounts = accounts.filter((a) => a.startsWith('Expenses:'));

	const prompt = `You are a transaction categorizer for an Indian personal finance app. Given payee names and expense categories, classify each payee into the most appropriate category.

Payees:
${payees.map((p, i) => `${i + 1}. ${p}`).join('\n')}

Categories:
${expenseAccounts.map((a) => `- ${a}`).join('\n')}

Respond with JSON only, no markdown. Format:
{"classifications": [{"payee": "...", "account": "...", "confidence": 0.0-1.0}]}

If unsure, use "Expenses:Uncategorized" with low confidence.`;

	try {
		const res = await fetch(`${url}/api/chat`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({
				model,
				messages: [{ role: 'user', content: prompt }],
				stream: false,
				format: {
					type: 'object',
					properties: {
						classifications: {
							type: 'array',
							items: {
								type: 'object',
								properties: {
									payee: { type: 'string' },
									account: { type: 'string' },
									confidence: { type: 'number' }
								},
								required: ['payee', 'account', 'confidence']
							}
						}
					},
					required: ['classifications']
				}
			}),
			signal: AbortSignal.timeout(30000)
		});

		const data = await res.json();
		const content = data.message?.content;
		if (!content) return [];

		const parsed = JSON.parse(content);
		return (parsed.classifications || []).filter(
			(c: AIClassification) => c.account && c.account.startsWith('Expenses:')
		);
	} catch {
		return [];
	}
}

export async function suggestRule(
	payee: string,
	account: string,
	opts?: { url?: string; model?: string }
): Promise<string | null> {
	const settings = loadSettings();
	const url = opts?.url || settings.ollamaUrl;
	const model = opts?.model || settings.ollamaModel;

	const prompt = `Given the payee name "${payee}", suggest a single regex pattern that would match this and similar variations (e.g., abbreviations, extra suffixes, case variations).

Respond with JSON only: {"pattern": "regex_string"}

Examples:
- "SWIGGY ORDER #1234" → {"pattern": "swiggy"}
- "Amazon Retail India" → {"pattern": "amazon.*"}
- "Netflix Subscription" → {"pattern": "netflix"}

The pattern should be case-insensitive. Keep it simple and broad enough to catch variants.`;

	try {
		const res = await fetch(`${url}/api/chat`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({
				model,
				messages: [{ role: 'user', content: prompt }],
				stream: false,
				format: {
					type: 'object',
					properties: {
						pattern: { type: 'string' }
					},
					required: ['pattern']
				}
			}),
			signal: AbortSignal.timeout(10000)
		});

		const data = await res.json();
		const content = data.message?.content;
		if (!content) return null;

		const parsed = JSON.parse(content);
		// Validate it's a valid regex
		new RegExp(parsed.pattern);
		return parsed.pattern;
	} catch {
		return null;
	}
}

export async function batchSuggestRules(
	payees: string[],
	opts?: { url?: string; model?: string }
): Promise<Record<string, string>> {
	if (payees.length === 0) return {};

	const settings = loadSettings();
	const url = opts?.url || settings.ollamaUrl;
	const model = opts?.model || settings.ollamaModel;

	const prompt = `Given these payee names, suggest one regex pattern per unique payee that would match it and similar variations.

Payees:
${payees.map((p, i) => `${i + 1}. ${p}`).join('\n')}

Respond with JSON only: {"rules": {"PAYEE_NAME": "regex_pattern", ...}}

The patterns should be case-insensitive and broad enough to catch variants.`;

	try {
		const res = await fetch(`${url}/api/chat`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({
				model,
				messages: [{ role: 'user', content: prompt }],
				stream: false,
				format: {
					type: 'object',
					properties: {
						rules: {
							type: 'object',
							additionalProperties: { type: 'string' }
						}
					},
					required: ['rules']
				}
			}),
			signal: AbortSignal.timeout(15000)
		});

		const data = await res.json();
		const content = data.message?.content;
		if (!content) return {};

		const parsed = JSON.parse(content);
		return parsed.rules || {};
	} catch {
		return {};
	}
}
