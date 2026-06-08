import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { readFileSync, writeFileSync, existsSync, copyFileSync, mkdirSync, readdirSync } from 'fs';
import { join, dirname } from 'path';
import { LEDGER_FILE, LEDGER_DIR } from '$lib/server/paths';
import { createBackup } from '$lib/server/backup';
import { rehydrateDb } from '$lib/server/app-state';
import { parseLedger } from '$lib/server/ledger';

export const GET: RequestHandler = async () => {
	try {
		let content = '';
		let parseStats: { transactions: number; warnings: string[] } = { transactions: 0, warnings: [] };

		if (existsSync(LEDGER_FILE)) {
			const mainContent = readFileSync(LEDGER_FILE, 'utf-8');
			content = mainContent;

			// If the main file has includes, read and append all included files
			const includeLines = mainContent.split('\n').filter(l => l.trim().startsWith('include '));
			if (includeLines.length > 0) {
				const dir = dirname(LEDGER_FILE);
				for (const line of includeLines) {
					const match = line.trim().match(/^include\s+(.+)$/);
					if (match) {
						const incPath = join(dir, match[1]);
						if (existsSync(incPath)) {
							content += '\n\n; --- ' + match[1] + ' ---\n';
							content += readFileSync(incPath, 'utf-8');
						}
					}
				}
			}
		}

		try {
			const parsed = parseLedger(LEDGER_FILE);
			parseStats.transactions = parsed.length;

			// Check for lines that look like malformed postings
			const lines = content.split('\n');
			let inTransaction = false;
			for (let i = 0; i < lines.length; i++) {
				const line = lines[i];
				const trimmed = line.trimEnd();

				if (trimmed === '' || trimmed.startsWith(';') || trimmed.startsWith('include ')) {
					inTransaction = false;
					continue;
				}

				if (!line.startsWith(' ') && !line.startsWith('\t') && /^\d{4}/.test(trimmed)) {
					inTransaction = true;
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
		// Attempt to restore from backup directory
		try {
			if (existsSync(backupPath)) {
				// Restore main file
				const mainBackup = join(backupPath, 'journal.ledger');
				if (existsSync(mainBackup)) {
					copyFileSync(mainBackup, LEDGER_FILE);
				}
				// Restore month files
				const backupLedgerDir = join(backupPath, 'ledger');
				if (existsSync(backupLedgerDir)) {
					mkdirSync(LEDGER_DIR, { recursive: true });
					for (const f of readdirSync(backupLedgerDir)) {
						copyFileSync(join(backupLedgerDir, f), join(LEDGER_DIR, f));
					}
				}
				rehydrateDb();
				return json({ error: `Write failed, restored from backup: ${String(e)}` }, { status: 500 });
			}
		} catch {
			return json({ error: `Write failed and backup restore also failed: ${String(e)}` }, { status: 500 });
		}
	}

	return json({ ok: true });
};
