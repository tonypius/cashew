import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { parseCsv } from '$lib/server/import';
import { computeHash } from '$lib/server/duplicate';
import { matchRule } from '$lib/server/rules';
import { appendTransactions } from '$lib/server/ledger';
import { createBackup } from '$lib/server/backup';
import { appendRule } from '$lib/server/rules';
import { getAppState, rehydrateDb } from '$lib/server/app-state';
import { BANK_PROFILES } from '$lib/constants';
import type { Transaction, ImportRow } from '$lib/types';
import Papa from 'papaparse';

// Step 1: Upload CSV and get raw preview (columns + sample rows)
export const POST: RequestHandler = async ({ request }) => {
	const formData = await request.formData();
	const file = formData.get('file') as File;
	const profileName = formData.get('bankProfile') as string;
	const mappingRaw = formData.get('mapping') as string | null;

	if (!file) {
		return json({ error: 'Missing file' }, { status: 400 });
	}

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
					if (columns.includes(colName)) {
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
	const account = profile?.account || 'Assets:Bank:Unknown';

	const parseResult = Papa.parse(csvContent, {
		header: true,
		skipEmptyLines: true,
		transformHeader: (h: string) => h.trim()
	});

	const transactions: ImportRow[] = parseResult.data
		.map((row: any) => {
			const dateRaw = mapping.date ? row[mapping.date]?.trim() : undefined;
			const payee = mapping.description ? row[mapping.description]?.trim() : undefined;
			if (!dateRaw || !payee) return null;

			const parts = dateRaw.split('/');
			const date = parts.length === 3
				? `${parts[2]}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`
				: dateRaw;

			const toPaisa = (v: string | undefined) => {
				if (!v || v.trim() === '') return undefined;
				const num = parseFloat(v.replace(/,/g, ''));
				return isNaN(num) ? undefined : Math.round(num * 100);
			};

			return {
				date,
				payee,
				debit: toPaisa(mapping.debit ? row[mapping.debit] : undefined),
				credit: toPaisa(mapping.credit ? row[mapping.credit] : undefined),
				reference: mapping.reference ? row[mapping.reference]?.trim() : undefined,
				raw: row
			} as ImportRow;
		})
		.filter((row): row is ImportRow => row !== null && row.date !== '');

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
		profile: profileName
	});
};

// Step 3: Confirm import
export const PUT: RequestHandler = async ({ request }) => {
	const body = await request.json();
	const { transactions, profileName } = body as {
		transactions: ImportRow[];
		profileName: string;
	};

	const profile = BANK_PROFILES.find((p) => p.name === profileName);
	if (!profile) {
		return json({ error: 'Unknown bank profile' }, { status: 400 });
	}

	const { rules } = getAppState();
	let categorized = 0;
	let review = 0;

	const matchedTxns: Transaction[] = [];
	const unmatchedTxns: Transaction[] = [];

	for (const row of transactions) {
		const amount = row.debit || row.credit || 0;
		if (amount === 0) continue;

		const matchedAccount = matchRule(row.payee, rules);

		if (matchedAccount) {
			categorized++;
			matchedTxns.push({
				id: 0,
				date: row.date,
				payee: row.payee,
				state: 'cleared',
				code: row.reference,
				postings: [
					{ account: matchedAccount, amount: Math.abs(amount), commodity: 'INR' },
					{
						account: profile.account,
						amount: row.debit ? -Math.abs(amount) : Math.abs(amount),
						commodity: 'INR'
					}
				]
			});
		} else {
			review++;
			unmatchedTxns.push({
				id: 0,
				date: row.date,
				payee: row.payee,
				state: 'uncleared',
				code: row.reference,
				postings: [
					{
						account: 'Expenses:Uncategorized',
						amount: Math.abs(amount),
						commodity: 'INR'
					},
					{
						account: profile.account,
						amount: row.debit ? -Math.abs(amount) : Math.abs(amount),
						commodity: 'INR'
					}
				]
			});
		}
	}

	createBackup('data/journal.ledger');
	appendTransactions('data/journal.ledger', [...matchedTxns, ...unmatchedTxns]);
	rehydrateDb();

	return json({ categorized, review, rulesGenerated: 0 });
};
