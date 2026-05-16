import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { readFileSync, writeFileSync, existsSync } from 'fs';
import { LEDGER_FILE } from '$lib/server/paths';
import { createBackup } from '$lib/server/backup';
import { rehydrateDb } from '$lib/server/app-state';
import { parseLedger } from '$lib/server/ledger';

export const GET: RequestHandler = async () => {
	try {
		const content = existsSync(LEDGER_FILE) ? readFileSync(LEDGER_FILE, 'utf-8') : '';
		let parseStats: { transactions: number; warnings: string[] } = { transactions: 0, warnings: [] };

		try {
			const parsed = parseLedger(LEDGER_FILE);
			parseStats.transactions = parsed.length;

			// Check for lines that look like malformed postings
			const lines = content.split('\n');
			let inTransaction = false;
			let txnHeader = '';
			for (let i = 0; i < lines.length; i++) {
				const line = lines[i];
				const trimmed = line.trimEnd();

				if (trimmed === '' || trimmed.startsWith(';')) {
					inTransaction = false;
					continue;
				}

				if (!line.startsWith(' ') && !line.startsWith('\t') && /^\d{4}/.test(trimmed)) {
					inTransaction = true;
					txnHeader = trimmed;
					continue;
				}

				if (inTransaction && (line.startsWith('    ') || line.startsWith('\t'))) {
					const postingMatch = trimmed.trimStart().match(/^([A-Za-z][\w:]+(?:\s+[\w:]+)*)\s{2,}(.+)$/);
					if (!postingMatch && !trimmed.trimStart().startsWith(';')) {
						parseStats.warnings.push(`Line ${i + 1}: Could not parse posting "${trimmed.trimStart()}"`);
					}
				}
			}
		} catch (e) {
			parseStats.warnings.push(`Parse error: ${String(e)}`);
		}

		return json({ content, parseStats });
	} catch {
		return json({ content: '', parseStats: { transactions: 0, warnings: [] } });
	}
};

export const PUT: RequestHandler = async ({ request }) => {
	const { content } = await request.json();
	if (typeof content !== 'string') {
		return json({ error: 'content must be a string' }, { status: 400 });
	}

	const backupPath = createBackup(LEDGER_FILE);

	try {
		writeFileSync(LEDGER_FILE, content, 'utf-8');
		rehydrateDb();
	} catch (e) {
		// Attempt to restore from backup
		try {
			const backupContent = readFileSync(backupPath, 'utf-8');
			writeFileSync(LEDGER_FILE, backupContent, 'utf-8');
			rehydrateDb();
			return json({ error: `Write failed, restored from backup: ${String(e)}` }, { status: 500 });
		} catch {
			return json({ error: `Write failed and backup restore also failed: ${String(e)}` }, { status: 500 });
		}
	}

	return json({ ok: true });
};
