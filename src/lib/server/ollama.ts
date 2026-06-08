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
	ollamaModel: 'qwen3.5:9b',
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
	payee: string;           // original raw payee (for matching)
	cleanedMerchant: string; // cleaned merchant name
	account: string;         // classified account from real account list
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

// --- Master System Prompt ---

const SYSTEM_PROMPT_BASE = `You are an expert financial data cleaner and transaction classification assistant.
Bank and credit card statements are highly distorted, compressed, or filled with system noise.

Your task is two-fold:
1. Parse the messy transaction string to isolate and reconstruct the true, clean merchant name.
2. Map that merchant to exactly ONE category from the Allowed Categories list provided below.

Strict Rules for Cleaning and Correction:
- Fix Word Splitting: Look for unnatural spaces inside words at the end or middle of strings (e.g., "FO OD" -> "Food", "STAR BUCKS" -> "Starbucks").
- Strip Gateway Clutter: Discard payment method prefixes, suffixes, and gateway codes (e.g., "UPI-", "PAYTM*", "POS *", "MARKETPLACE").
- Handle Concatenations: Split glued-together words to extract the brand name (e.g., "HELPUBER.COM" -> "Uber").
- Expand Abbreviations: Translate common statement shortcuts (e.g., "AMZN" -> "Amazon", "NFLX" -> "Netflix", "WMT" -> "Walmart").
- Drop Location Codes: Ignore state/country suffixes or store numbers at the end (e.g., "CA", "NY", "STORE 1042").

Output Format:
You must respond ONLY with a valid, clean JSON object. Do not include markdown code blocks, intros, or summaries. Use this exact schema:
{
  "cleaned_merchant": "Reconstructed clean merchant name",
  "category": "Matched category from the allowed list",
  "confidence_score": 85
}

If you absolutely cannot determine the merchant or it doesn't fit a category, use "Uncategorized" for both merchant and category.

Few-Shot Examples for Guidance:

Input: "UPI-SWIGGY@OKAXIS"
Output: {"cleaned_merchant": "Swiggy", "category": "Dining", "confidence_score": 95}

Input: "HELPUBER.COM CA"
Output: {"cleaned_merchant": "Uber", "category": "Transport", "confidence_score": 90}

Input: "AMZNMKTP US*1A2B"
Output: {"cleaned_merchant": "Amazon Marketplace", "category": "Shopping", "confidence_score": 88}

Input: "PURCHASEWM-SUPER C ENTE R"
Output: {"cleaned_merchant": "Walmart Supercenter", "category": "Groceries", "confidence_score": 85}

Input: "NETFLIX.COM DIGI TAL"
Output: {"cleaned_merchant": "Netflix", "category": "Entertainment", "confidence_score": 95}

Input: "MCDONALDS FO OD DE"
Output: {"cleaned_merchant": "McDonald's", "category": "Dining", "confidence_score": 90}

Input: "PAYTM*STAR BUCKS COF"
Output: {"cleaned_merchant": "Starbucks", "category": "Dining", "confidence_score": 92}`;

// --- Corrections / learning ---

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
			return { autoPromotedRule: null };
		}
	}

	return { autoPromotedRule: null };
}

export function checkAutoPromotion(payee: string): { pattern: string; account: string } | null {
	const corrections = loadCorrections();
	const payeeAccepts = corrections.filter(
		(c) => c.payee === payee && c.accepted
	);

	if (payeeAccepts.length >= 3 && payeeAccepts.length % 3 === 0) {
		const last = payeeAccepts[payeeAccepts.length - 1];
		const pattern = payee.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').toLowerCase();
		return { pattern: `(?i)${pattern}`, account: last.userCategory };
	}

	return null;
}

function buildFewShotBlock(corrections: AICorrection[]): string {
	if (corrections.length === 0) return '';
	const recent = corrections.slice(-10);
	const examples = recent
		.map((c) => {
			if (c.accepted) {
				return `Input: "${c.input}" -> CORRECT: category="${c.userCategory}"`;
			}
			return `Input: "${c.input}" -> NOT "${c.aiCategory}", should be "${c.userCategory}"`;
		})
		.join('\n');
	return `\n\nLearn from past user corrections:\n${examples}`;
}

// --- API helpers ---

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

// --- Single transaction classifier (parallel worker) ---

interface SingleResult {
	payee: string;
	cleanedMerchant: string;
	account: string;
	confidence: number;
}

async function classifySingle(
	payee: string,
	systemPrompt: string,
	url: string,
	model: string
): Promise<SingleResult> {
	const fallback: SingleResult = {
		payee,
		cleanedMerchant: payee,
		account: 'Expenses:Uncategorized',
		confidence: 0
	};

	try {
		const res = await fetch(`${url}/api/generate`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({
				model,
				system: systemPrompt,
				prompt: `Transaction: "${payee}"`,
				format: {
					type: 'object',
					properties: {
						cleaned_merchant: { type: 'string' },
						category: { type: 'string' },
						confidence_score: { type: 'integer', minimum: 0, maximum: 100 }
					},
					required: ['cleaned_merchant', 'category', 'confidence_score']
				},
				options: {
					temperature: 0.0,
					num_predict: 45
				},
				stream: false
			}),
			signal: AbortSignal.timeout(30000)
		});

		if (!res.ok) return fallback;

		const data = await res.json();
		const content = data.response;
		if (!content) return fallback;

		const parsed = JSON.parse(content);
		const cleanedMerchant = parsed.cleaned_merchant || payee;
		const category = parsed.category || 'Uncategorized';
		const confidence = Math.min(100, Math.max(0, parsed.confidence_score || 0)) / 100;

		return {
			payee,
			cleanedMerchant,
			account: category.startsWith('Expenses:') ? category : `Expenses:${category}`,
			confidence
		};
	} catch {
		return fallback;
	}
}

// --- Main classifier: parallel workers ---

export async function classifyTransactions(
	payees: string[],
	accounts: string[],
	opts?: { url?: string; model?: string }
): Promise<AIClassification[]> {
	if (payees.length === 0 || accounts.length === 0) return [];

	const settings = loadSettings();
	const url = opts?.url || settings.ollamaUrl;
	const model = opts?.model || settings.ollamaModel;

	// Build allowed categories from real accounts
	const expenseAccounts = accounts.filter((a) => a.startsWith('Expenses:'));
	const allowedCategories = [...expenseAccounts, 'Expenses:Uncategorized'];

	// Build system prompt with real account list + few-shot corrections
	const corrections = loadCorrections();
	const fewShotBlock = buildFewShotBlock(corrections);
	const systemPrompt = SYSTEM_PROMPT_BASE +
		`\n\nALLOWED CATEGORIES (pick the closest match):\n${JSON.stringify(allowedCategories)}` +
		fewShotBlock;

	// Parallel workers — process all payees concurrently
	const results = await Promise.allSettled(
		payees.map(p => classifySingle(p, systemPrompt, url, model))
	);

	// Map to AIClassification, generate simple regex from cleaned merchant
	return results
		.filter((r): r is PromiseFulfilledResult<SingleResult> => r.status === 'fulfilled')
		.map((r) => {
			const { payee, cleanedMerchant, account, confidence } = r.value;
			// Generate a simple regex from the cleaned merchant name
			const regexBase = cleanedMerchant
				.replace(/[^a-zA-Z0-9\s]/g, '')
				.trim()
				.split(/\s+/)
				.slice(0, 2) // Use first 2 words for regex
				.join('\\s+');
			const regexRule = regexBase ? `(?i)${regexBase}` : '';

			return {
				payee,
				cleanedMerchant,
				account,
				confidence,
				regexRule
			};
		});
}

// --- Rule suggestion (used by review page) ---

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

// --- AI Accuracy stats ---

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

	const payeeAcceptCounts: Record<string, number> = {};
	for (const c of corrections) {
		if (c.accepted) {
			payeeAcceptCounts[c.payee] = (payeeAcceptCounts[c.payee] || 0) + 1;
		}
	}
	const autoPromoted = Object.values(payeeAcceptCounts).filter((n) => n >= 3).length;

	return { total, accepted, corrected, autoPromoted };
}
