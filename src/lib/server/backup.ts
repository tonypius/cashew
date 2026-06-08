import { copyFileSync, existsSync, mkdirSync, readdirSync } from 'fs';
import { join } from 'path';
import { BACKUP_DIR, LEDGER_DIR } from '$lib/server/paths';

export function createBackup(filePath: string): string {
	if (!existsSync(filePath)) return '';
	mkdirSync(BACKUP_DIR, { recursive: true });

	const timestamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 15);
	const backupDir = join(BACKUP_DIR, `ledger_${timestamp}`);

	mkdirSync(backupDir, { recursive: true });

	// Copy main journal.ledger
	const baseName = filePath.split('/').pop() || 'journal.ledger';
	copyFileSync(filePath, join(backupDir, baseName));

	// Copy all month files from data/ledger/
	if (existsSync(LEDGER_DIR)) {
		const monthFiles = readdirSync(LEDGER_DIR).filter(f => f.endsWith('.ledger'));
		if (monthFiles.length > 0) {
			const ledgerBackupDir = join(backupDir, 'ledger');
			mkdirSync(ledgerBackupDir, { recursive: true });
			for (const f of monthFiles) {
				copyFileSync(join(LEDGER_DIR, f), join(ledgerBackupDir, f));
			}
		}
	}

	return backupDir;
}
