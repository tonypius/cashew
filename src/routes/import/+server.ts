import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { parseCsv } from '$lib/server/import';
import { computeHash } from '$lib/server/duplicate';
import { matchRule } from '$lib/server/rules';
import { appendTransactions } from '$lib/server/ledger';
import { createBackup } from '$lib/server/backup';
import { getAppState, rehydrateDb } from '$lib/server/app-state';
import { BANK_PROFILES } from '$lib/constants';
import { classifyTransactions, loadSettings, saveCorrection } from '$lib/server/ollama';
import type { Transaction, ImportRow } from '$lib/types';
import Papa from 'papaparse';
import { extractPdfTable } from '$lib/server/pdf-extract';
import { loadTemplates } from '$lib/server/pdf-templates';



function isRefundPayee(payee: string): boolean {
	return /\b(refund|reversal|reversed|cancelled|cancellation|returned)\b/i.test(payee);
}

function isReimbursementPayee(payee: string): boolean {
	return /\b(reimbursement|reimb)\b/i.test(payee);
}

function detectAutoTags(payee: string): string[] {
	const autoTags: string[] = [];
	if (isRefundPayee(payee)) autoTags.push('#refund');
	if (isReimbursementPayee(payee)) autoTags.push('#reimbursement');
	return autoTags;
}

function parseDate(dateRaw: string): string {
	const MONTHS: Record<string, string> = {
		jan: '01', feb: '02', mar: '03', apr: '04', may: '05', jun: '06',
		jul: '07', aug: '08', sep: '09', oct: '10', nov: '11', dec: '12'
	};
	if (/^\d{4}-\d{2}-\d{2}$/.test(dateRaw)) return dateRaw;

	// Try delimiter-based: DD/MM/YYYY, DD-MM-YYYY, DD.MM.YYYY, YYYY/MM/DD
	const parts = dateRaw.split(/[\/\-\.]/);
	if (parts.length === 3) {
		const [p0, p1, p2] = parts;
		if (p2.length === 4) {
			const mm = MONTHS[p1.toLowerCase().substring(0, 3)] || p1.padStart(2, '0');
			return `${p2}-${mm}-${p0.padStart(2, '0')}`;
		} else if (p0.length === 4) {
			return `${p0}-${p1.padStart(2, '0')}-${p2.padStart(2, '0')}`;
		}
	}

	// Try space-delimited: "DD Mon YY" or "DD Mon YYYY"
	const spaceParts = dateRaw.split(/\s+/);
	if (spaceParts.length === 3) {
		const [d, mon, y] = spaceParts;
		const mm = MONTHS[mon.toLowerCase().substring(0, 3)];
		const fullYear = y.length === 2 ? `20${y}` : y;
		if (mm) return `${fullYear}-${mm}-${d.padStart(2, '0')}`;
	}

	return dateRaw;
}

/**
 * Convert a spreadsheet-style column label to a 0-based index.
 * "A" → 0, "B" → 1, "Z" → 25, "AA" → 26
 */
function columnLabelToIndex(label: string): number {
	let index = 0;
	for (let i = 0; i < label.length; i++) {
		index = index * 26 + (label.charCodeAt(i) - 64);
	}
	return index - 1;
}

/**
 * Resolve a column mapping value to start and end indices.
 * Single column: "A" → { start: 0, end: 0 }
 * Range: "B-E" → { start: 1, end: 4 }
 * Empty: "" → { start: -1, end: -1 }
 */
function resolveColumnRange(mapping: string): { start: number; end: number } {
	if (!mapping || mapping.trim() === '') return { start: -1, end: -1 };
	const parts = mapping.split('-');
	if (parts.length === 1) {
		const idx = columnLabelToIndex(parts[0].trim().toUpperCase());
		return { start: idx, end: idx };
	}
	return {
		start: columnLabelToIndex(parts[0].trim().toUpperCase()),
		end: columnLabelToIndex(parts[1].trim().toUpperCase())
	};
}

/**
 * Extract a cell value from a row using a column mapping.
 * Handles both single columns ("A") and ranges ("B-E").
 */
function resolveCell(row: string[], mapping: string): string | undefined {
	const { start, end } = resolveColumnRange(mapping);
	if (start < 0 || start >= row.length) return undefined;
	if (start === end) return row[start]?.trim() || undefined;
	// Range: merge cells
	const parts: string[] = [];
	for (let i = start; i <= Math.min(end, row.length - 1); i++) {
		if (row[i]?.trim()) parts.push(row[i].trim());
	}
	return parts.length > 0 ? parts.join(' ') : undefined;
}

	function validateBalance(txns: Transaction[]) {
		const bad = txns.filter(t => t.postings.reduce((s, p) => s + p.amount, 0) !== 0);
		if (bad.length > 0) {
			console.error(`[import] ${bad.length} transaction(s) fail balance check:`);
			for (const t of bad) {
				const sum = t.postings.reduce((s, p) => s + p.amount, 0);
				console.error(`  ${t.date} ${t.payee}: postings sum=${sum}`);
			}
		}
	}
// Step 1: Upload CSV and get raw preview (columns + sample rows)
export const POST: RequestHandler = async ({ request }) => {
	const formData = await request.formData();
	const file = formData.get('file') as File;
	const profileName = formData.get('bankProfile') as string;
	const mappingRaw = formData.get('mapping') as string | null;
	const accountOverride = formData.get('account') as string | null;

	if (!file) {
		return json({ error: 'Missing file' }, { status: 400 });
	}

	const fileName = file.name.toLowerCase();
	const isPdf = fileName.endsWith('.pdf');
	const pdfPassword = formData.get('password') as string | null;

	// ===== PDF PATH =====
	if (isPdf) {
		const buffer = Buffer.from(await file.arrayBuffer());
		const extractResult = await extractPdfTable(buffer, pdfPassword || undefined);

		if (extractResult.error) {
			return json({ error: extractResult.error }, { status: 400 });
		}

		// No mapping — return preview
		if (!mappingRaw) {
			const sampleRows = extractResult.rows.slice(0, 5).map(row => {
				const obj: Record<string, string> = {};
				extractResult.columns.forEach((col, i) => {
					obj[col] = row[i] || '';
				});
				return obj;
			});

			// Auto-detect mapping from PDF template
			let autoMapping: Record<string, string> | null = null;
			if (profileName) {
				const templates = loadTemplates();
				const template = templates.find(t => t.name === profileName);
				if (template) {
					autoMapping = {};
					const mappingFields: [string, string][] = [
						['date', template.columnMapping.date],
						['description', template.columnMapping.description],
						['debit', template.columnMapping.debit],
						['credit', template.columnMapping.credit],
						['amount', template.columnMapping.amount],
						['reference', template.columnMapping.reference],
					];
					for (const [field, colRef] of mappingFields) {
						if (colRef && colRef.trim() !== '') {
							autoMapping[field] = colRef;
						}
					}
				}
			}

			return json({
				columns: extractResult.columns,
				sampleRows,
				autoMapping,
				totalRows: extractResult.totalRows,
				isPdf: true
			});
		}

		// Mapping provided — parse into ImportRow[]
		const mapping = JSON.parse(mappingRaw) as Record<string, string>;
		const templates = loadTemplates();
		const template = templates.find(t => t.name === profileName);
		const account = accountOverride || template?.account || 'Assets:Bank:Unknown';

		const toPaisa = (v: string | undefined) => {
			if (!v || v.trim() === '') return undefined;
			// Try direct parse first
			const cleaned = v.replace(/,/g, '');
			const direct = parseFloat(cleaned);
			if (!isNaN(direct)) return Math.round(direct * 100);
			// Extract first number from mixed text (e.g. "KAR 1,200.00" → 120000)
			const match = cleaned.match(/-?[\d.]+/);
			if (match) {
				const num = parseFloat(match[0]);
				if (!isNaN(num)) return Math.round(num * 100);
			}
			return undefined;
		};

		const errors: { row: number; message: string }[] = [];
		const transactions: ImportRow[] = [];

		// Apply row filter if template has one
		let filteredRows = extractResult.rows;
		if (template?.rowFilter) {
			try {
				const filterRegex = new RegExp(template.rowFilter);
				filteredRows = extractResult.rows.filter(row => {
					const rowText = row.join(' ');
					return filterRegex.test(rowText);
				});
			} catch {
				// Invalid regex — use unfiltered rows
			}
		}

		filteredRows.forEach((row, idx) => {
			try {
				const dateRaw = mapping.date ? resolveCell(row, mapping.date) : undefined;
				const payee = mapping.description ? resolveCell(row, mapping.description) : undefined;

				if (!dateRaw || !payee) {
					if (dateRaw || payee) {
						errors.push({ row: idx + 1, message: 'Missing date or description' });
					}
					return;
				}

				const date = parseDate(dateRaw);

				let debit = toPaisa(mapping.debit ? resolveCell(row, mapping.debit) : undefined);
				let credit = toPaisa(mapping.credit ? resolveCell(row, mapping.credit) : undefined);

				// Single amount column: positive = credit, negative = debit
				if (!debit && !credit && mapping.amount) {
					const amountVal = toPaisa(resolveCell(row, mapping.amount));
					if (amountVal != null) {
						if (amountVal < 0) {
							debit = Math.abs(amountVal);
						} else {
							credit = amountVal;
						}
					}
				}

				if (!debit && !credit) {
					errors.push({ row: idx + 1, message: 'No amount found' });
					return;
				}

				// Build raw object from row
				const raw: Record<string, string> = {};
				extractResult.columns.forEach((col, i) => {
					raw[col] = row[i] || '';
				});

				transactions.push({
					date,
					payee,
					debit,
					credit,
					reference: mapping.reference ? resolveCell(row, mapping.reference) : undefined,
					raw
				});
			} catch (e) {
				errors.push({ row: idx + 1, message: String(e) });
			}
		});

		// Duplicate detection (same as CSV)
		const { db } = getAppState();
		const existingHashes = new Set(
			(db.prepare('SELECT hash FROM transactions WHERE hash IS NOT NULL').all() as any[]).map(
				(r) => r.hash
			)
		);

		const newTransactions = transactions.filter((row) => {
			const amount = row.debit || row.credit || 0;
			const hash = computeHash(row.date, amount, row.payee, account);
			return !existingHashes.has(hash);
		});

		return json({
			transactions: newTransactions,
			duplicates: transactions.length - newTransactions.length,
			errors: errors.length > 0 ? errors : undefined,
			profile: profileName
		});
	}

	// ===== CSV PATH (existing, unchanged) =====
	const csvContent = await file.text();

	// If no mapping provided, return raw column preview
	if (!mappingRaw) {
		const parseResult = Papa.parse(csvContent, {
			header: true,
			skipEmptyLines: true,
			transformHeader: (h: string) => h.trim()
		});

		const columns = parseResult.meta.fields || [];
		const sampleRows = parseResult.data.slice(0, 5);

		// Auto-detect mapping from bank profile
		let autoMapping: Record<string, string> | null = null;
		if (profileName) {
			const profile = BANK_PROFILES.find((p) => p.name === profileName);
			if (profile) {
				autoMapping = {};
				const profileKeys: [string, string][] = [
					['dateColumn', 'date'],
					['descriptionColumn', 'description'],
					['debitColumn', 'debit'],
					['creditColumn', 'credit']
				];
				if (profile.referenceColumn) {
					profileKeys.push(['referenceColumn', 'reference']);
				}
				for (const [profileKey, fieldRole] of profileKeys) {
					const colName = (profile as any)[profileKey] as string;
					if (colName && columns.includes(colName)) {
						autoMapping![fieldRole] = colName;
					}
				}
			}
		}

		return json({
			columns,
			sampleRows,
			autoMapping,
			totalRows: parseResult.data.length
		});
	}

	// Mapping provided — parse with custom mapping
	const mapping = JSON.parse(mappingRaw) as Record<string, string>;
	const profile = BANK_PROFILES.find((p) => p.name === profileName);
	const account = accountOverride || profile?.account || 'Assets:Bank:Unknown';

	const parseResult = Papa.parse(csvContent, {
		header: true,
		skipEmptyLines: true,
		transformHeader: (h: string) => h.trim()
	});

	const toPaisa = (v: string | undefined) => {
		if (!v || v.trim() === '') return undefined;
		const num = parseFloat(v.replace(/,/g, ''));
		return isNaN(num) ? undefined : Math.round(num * 100);
	};

	const errors: { row: number; message: string }[] = [];
	const transactions: ImportRow[] = [];

	parseResult.data.forEach((row: any, idx: number) => {
		try {
			const dateRaw = mapping.date ? row[mapping.date]?.trim() : undefined;
			const payee = mapping.description ? row[mapping.description]?.trim() : undefined;

			if (!dateRaw || !payee) {
				if (dateRaw || payee) {
					errors.push({ row: idx + 1, message: 'Missing date or description' });
				}
				return;
			}

			const date = parseDate(dateRaw);

			let debit = toPaisa(mapping.debit ? row[mapping.debit] : undefined);
			let credit = toPaisa(mapping.credit ? row[mapping.credit] : undefined);

			// Single amount column: positive = credit, negative = debit
			if (!debit && !credit && mapping.amount) {
				const amountVal = toPaisa(row[mapping.amount]);
				if (amountVal != null) {
					if (amountVal < 0) {
						debit = Math.abs(amountVal);
					} else {
						credit = amountVal;
					}
				}
			}

			if (!debit && !credit) {
				errors.push({ row: idx + 1, message: 'No amount found' });
				return;
			}

			transactions.push({
				date,
				payee,
				debit,
				credit,
				reference: mapping.reference ? row[mapping.reference]?.trim() : undefined,
				raw: row
			});
		} catch (e) {
			errors.push({ row: idx + 1, message: String(e) });
		}
	});

	// Duplicate detection
	const { db } = getAppState();
	const existingHashes = new Set(
		(db.prepare('SELECT hash FROM transactions WHERE hash IS NOT NULL').all() as any[]).map(
			(r) => r.hash
		)
	);

	const newTransactions = transactions.filter((row) => {
		const amount = row.debit || row.credit || 0;
		const hash = computeHash(row.date, amount, row.payee, account);
		return !existingHashes.has(hash);
	});

	return json({
		transactions: newTransactions,
		duplicates: transactions.length - newTransactions.length,
		errors: errors.length > 0 ? errors : undefined,
		profile: profileName
	});
};

// Step 3: Confirm import
export const PUT: RequestHandler = async ({ request }) => {
	const body = await request.json();
	const { transactions, profileName, account: accountOverride, tags: tagsRaw } = body as {
		transactions: ImportRow[];
		profileName: string;
		account?: string;
		tags?: string;
	};

	const profile = BANK_PROFILES.find((p) => p.name === profileName);
	const account = accountOverride || profile?.account || 'Assets:Bank:Unknown';

	// Parse tags
	const tags = tagsRaw
		? tagsRaw.trim().split(/\s+/).filter(Boolean).map((t: string) => t.startsWith('#') ? t : '#' + t)
		: [];

	const { rules, db } = getAppState();
	let categorized = 0;
	let aiCategorized = 0;
	let review = 0;

	const matchedTxns: Transaction[] = [];
	const unmatchedTxns: Transaction[] = [];

	for (const row of transactions) {
		const amount = row.debit || row.credit || 0;
		if (amount === 0) continue;

		const matchedAccount = matchRule(row.payee, rules);

			if (matchedAccount) {
				categorized++;
				const autoTags = detectAutoTags(row.payee);
				const allTags = [...new Set([...tags, ...autoTags])];
				const expenseAmount = row.debit ? Math.abs(amount) : -Math.abs(amount);
				const contraAmount = row.debit ? -Math.abs(amount) : Math.abs(amount);
				matchedTxns.push({
					id: 0,
					date: row.date,
					payee: row.payee,
					state: 'cleared',
					code: row.reference,
					postings: [
						{ account: matchedAccount, amount: expenseAmount, commodity: 'INR' },
						{ account: account, amount: contraAmount, commodity: 'INR' }
					],
					metadata: allTags.length > 0 ? { tags: allTags } : undefined
				});
			} else {
				const autoTags = detectAutoTags(row.payee);
				const allTags = [...new Set([...tags, ...autoTags])];
				const expenseAmount = row.debit ? Math.abs(amount) : -Math.abs(amount);
				const contraAmount = row.debit ? -Math.abs(amount) : Math.abs(amount);
				unmatchedTxns.push({
					id: 0,
					date: row.date,
					payee: row.payee,
					state: 'uncleared',
					code: row.reference,
					postings: [
						{ account: 'Expenses:Uncategorized', amount: expenseAmount, commodity: 'INR' },
						{ account: account, amount: contraAmount, commodity: 'INR' }
					],
					metadata: allTags.length > 0 ? { tags: allTags } : undefined
				});
			}
		}

	// AI auto-categorization for unmatched transactions
	const settings = loadSettings();
	if (settings.aiEnabled && unmatchedTxns.length > 0) {
		const uniquePayees = [...new Set(unmatchedTxns.map((t) => t.payee))];
		const allAccounts = (db.prepare('SELECT name FROM accounts').all() as any[]).map((r) => r.name);

		const aiResults = await classifyTransactions(uniquePayees, allAccounts);
		const aiMap = new Map(
			aiResults
				.filter((r) => r.confidence >= settings.confidenceThreshold && r.account !== 'Expenses:Uncategorized')
				.map((r) => [r.payee, { account: r.account, cleanedMerchant: r.cleanedMerchant, regexRule: r.regexRule }])
		);

		const stillUnmatched: Transaction[] = [];
		for (const txn of unmatchedTxns) {
			const aiMatch = aiMap.get(txn.payee);
			if (aiMatch) {
				aiCategorized++;
				const existingMeta = txn.metadata || {};
				matchedTxns.push({
					...txn,
					payee: aiMatch.cleanedMerchant || txn.payee,
					state: 'cleared',
					code: txn.code ? `${txn.code} (ai)` : '(ai)',
					postings: txn.postings.map((p) =>
						p.account === 'Expenses:Uncategorized'
							? { ...p, account: aiMatch.account }
							: p
					),
					metadata: {
						...existingMeta,
						rawPayee: txn.payee,
						tags: existingMeta.tags || []
					}
				});
			} else {
				review++;
				stillUnmatched.push(txn);
			}
		}

		validateBalance([...matchedTxns, ...stillUnmatched]);

		try {
			createBackup('data/journal.ledger');
			appendTransactions('data/journal.ledger', [...matchedTxns, ...stillUnmatched]);
			rehydrateDb();
		} catch (e) {
			return json({ error: `Write failed: ${String(e)}` }, { status: 500 });
		}

		return json({ categorized, aiCategorized, review, rulesGenerated: 0 });
	}

	review = unmatchedTxns.length;

	validateBalance([...matchedTxns, ...unmatchedTxns]);

	try {
		createBackup('data/journal.ledger');
		appendTransactions('data/journal.ledger', [...matchedTxns, ...unmatchedTxns]);
		rehydrateDb();
	} catch (e) {
		return json({ error: `Write failed: ${String(e)}` }, { status: 500 });
	}

	return json({ categorized, aiCategorized: 0, review, rulesGenerated: 0 });
};
