import { copyFileSync, existsSync, mkdirSync } from 'fs';
import { join } from 'path';
import { BACKUP_DIR } from '$lib/server/paths';

export function createBackup(filePath: string): string {
	if (!existsSync(filePath)) return '';
	mkdirSync(BACKUP_DIR, { recursive: true });

	const timestamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 15);
	const baseName = filePath.split('/').pop() || 'file';
	const backupName = `${baseName}_${timestamp}.bak`;
	const backupPath = join(BACKUP_DIR, backupName);

	copyFileSync(filePath, backupPath);
	return backupPath;
}
