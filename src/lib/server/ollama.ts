import { readFileSync, writeFileSync, existsSync } from 'fs';
import { join } from 'path';
import { DATA_DIR } from '$lib/server/paths';

const SETTINGS_FILE = join(DATA_DIR, 'settings.json');
const CORRECTIONS_FILE = join(DATA_DIR, 'ai-corrections.json');

export interface AppSettings {
	ollamaUrl: string;
	ollamaModel: string;
	aiEnabled: boolean;
	confidenceThreshold: number;
	pdfPassword: string;
}

const DEFAULTS: AppSettings = {
	ollamaUrl: 'http://localhost:11434',
	ollamaModel: 'qwen2.5-coder:7b-instruct-q8_0',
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
	regexRule: string;
}

export interface AICorrection {
	timestamp: string;
	input: string;
	payee: string;
	aiCategory: string;
	userCategory: string;
	accepted: boolean;
}

const SYSTEM_PROMPT = `You are a deterministic financial parsing engine. Your job is to classify raw Indian banking transaction strings into specific predefined categories and generate a robust, case-insensitive regular expression (Regex) rule to catch future transactions from the same vendor.

RULES:
1. You must ONLY output valid JSON. No conversational text, no explanations.
2. The category MUST be selected from the Allowed Categories list provided below. If you are entirely unsure, use "Expenses:Uncategorized".
3. The regex_rule must isolate the core vendor name and ignore dynamic data like dates, UPI reference numbers, or exact amounts.
   - BAD: \`UPI/ZOMATO/12345678\`
   - GOOD: \`(?i)zomato\`
   - BAD: \`POS 4567 RELIANCE SMART\`
   - GOOD: \`(?i)reliance\\s*smart\`
4. The confidence_score must be an integer between 0 and 100.`;

function buildSchema(allowedCategories: string[]) {
	return {
		type: 'object' as const,
		properties: {
			results: {
				type: 'array' as const,
				items: {
					type: 'object' as const,
					properties: {
						original_transaction: { type: 'string' as const },
						suggested_category: {
							type: 'string' as const,
							enum: allowedCategories
						},
						regex_rule: { type: 'string' as const },
						confidence_score: { type: 'integer' as const, minimum: 0, maximum: 100 }
					},
					required: ['original_transaction', 'suggested_category', 'regex_rule', 'confidence_score']
				}
			}
		},
		required: ['results']
	};
}

function loadCorrections(): AICorrection[] {
	if (!existsSync(CORRECTIONS_FILE)) return [];
	try {
		return JSON.parse(readFileSync(CORRECTIONS_FILE, 'utf-8'));
	} catch {
		return [];
	}
}

export function saveCorrection(correction: AICorrection): { autoPromotedRule: { pattern: string; account: string } | null } {
	const corrections = loadCorrections();
	corrections.push(correction);
	writeFileSync(CORRECTIONS_FILE, JSON.stringify(corrections, null, 2));

	// Check auto-promotion: 3+ accepted AI suggestions for same payee → permanent rule
	if (correction.accepted) {
		const payeeAccepts = corrections.filter(
			(c) => c.payee === correction.payee && c.accepted
		);
		if (payeeAccepts.length >= 3 && payeeAccepts.length % 3 === 0) {
			const lastAccepted = payeeAccepts[payeeAccepts.length - 1];
			// Use the regex from the most recent AI suggestion that was accepted
			// Fall back to simple escaped payee name
			return { autoPromotedRule: null }; // We'll return the rule data via a separate check
		}
	}

	return { autoPromotedRule: null };
}

export function checkAutoPromotion(payee: string): { pattern: string; account: string } | null {
	const corrections = loadCorrections();
	const payeeAccepts = corrections.filter(
		(c) => c.payee === payee && c.accepted
	);

	// Need exactly 3, 6, 9... accepted (to avoid re-promoting)
	if (payeeAccepts.length >= 3 && payeeAccepts.length % 3 === 0) {
		const last = payeeAccepts[payeeAccepts.length - 1];
		const pattern = payee.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').toLowerCase();
		return { pattern: `(?i)${pattern}`, account: last.userCategory };
	}

	return null;
}

function buildFewShotBlock(corrections: AICorrection[]): string {
	if (corrections.length === 0) return '';
	const recent = corrections.slice(-20);
	const examples = recent
		.map((c) => {
			if (c.accepted) {
				return `"${c.input}" → ${c.userCategory} (CORRECT)`;
			}
			return `"${c.input}" → NOT ${c.aiCategory}, should be ${c.userCategory} (CORRECTION)`;
		})
		.join('\n');
	return `\n\nLEARN FROM PAST CORRECTIONS:\n${examples}`;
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
	const allowedCategories = [
		...expenseAccounts,
		'Expenses:Uncategorized'
	];

	const corrections = loadCorrections();
	const fewShotBlock = buildFewShotBlock(corrections);
	const systemContent = SYSTEM_PROMPT + `\n\nALLOWED CATEGORIES:\n${JSON.stringify(allowedCategories)}` + fewShotBlock;

	// Batch payees in groups of 20 to avoid context overflow
	const BATCH_SIZE = 20;
	const allResults: AIClassification[] = [];

	for (let i = 0; i < payees.length; i += BATCH_SIZE) {
		const batch = payees.slice(i, i + BATCH_SIZE);
		const userContent = `Classify the following transactions:\n${batch.map((p, idx) => `${idx + 1}. ${p}`).join('\n')}`;

		try {
			const res = await fetch(`${url}/api/chat`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					model,
					messages: [
						{ role: 'system', content: systemContent },
						{ role: 'user', content: userContent }
					],
					stream: false,
					format: buildSchema(allowedCategories),
					options: {
						temperature: 0.0,
						num_ctx: 4096,
						keep_alive: '5m'
					}
				}),
				signal: AbortSignal.timeout(120000)
			});

			if (!res.ok) continue;

			const data = await res.json();
			const msgContent = data.message?.content;
			if (!msgContent) continue;

			const parsed = JSON.parse(msgContent);
			const batchResults = (parsed.results || [])
				.filter((r: any) => r.suggested_category && r.suggested_category.startsWith('Expenses:'))
				.map((r: any) => ({
					payee: r.original_transaction,
					account: r.suggested_category,
					confidence: (r.confidence_score ?? 0) / 100,
					regexRule: r.regex_rule || ''
				}));
			allResults.push(...batchResults);
		} catch {
			continue;
		}
	}

	return allResults;
}

export async function suggestRule(
	payee: string,
	account: string,
	opts?: { url?: string; model?: string }
): Promise<string | null> {
	const settings = loadSettings();
	const url = opts?.url || settings.ollamaUrl;
	const model = opts?.model || settings.ollamaModel;

	const prompt = `Given the payee name "${payee}", suggest a single regex pattern that would match this and similar variations.

Rules:
- Isolate the core vendor name, ignore dates, UPI refs, amounts
- Use (?i) prefix for case-insensitive matching
- BAD: UPI/ZOMATO/12345678
- GOOD: (?i)zomato

Respond with JSON only: {"pattern": "regex_string"}`;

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
				},
				options: {
					temperature: 0.0,
					num_ctx: 1024,
					keep_alive: '5m'
				}
			}),
			signal: AbortSignal.timeout(10000)
		});

		const data = await res.json();
		const content = data.message?.content;
		if (!content) return null;

		const parsed = JSON.parse(content);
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

Rules:
- Isolate the core vendor name, ignore dates, UPI refs, amounts
- Use (?i) prefix for case-insensitive matching

Payees:
${payees.map((p, i) => `${i + 1}. ${p}`).join('\n')}

Respond with JSON only: {"rules": {"PAYEE_NAME": "regex_pattern", ...}}`;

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
				},
				options: {
					temperature: 0.0,
					num_ctx: 2048,
					keep_alive: '5m'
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

export function getAIAccuracy(): {
	total: number;
	accepted: number;
	corrected: number;
	autoPromoted: number;
} {
	const corrections = loadCorrections();
	const total = corrections.length;
	const accepted = corrections.filter((c) => c.accepted).length;
	const corrected = corrections.filter((c) => !c.accepted).length;

	// Count auto-promoted: payees with 3+ accepts where AI was right
	const payeeAcceptCounts: Record<string, number> = {};
	for (const c of corrections) {
		if (c.accepted) {
			payeeAcceptCounts[c.payee] = (payeeAcceptCounts[c.payee] || 0) + 1;
		}
	}
	const autoPromoted = Object.values(payeeAcceptCounts).filter((n) => n >= 3).length;

	return { total, accepted, corrected, autoPromoted };
}
