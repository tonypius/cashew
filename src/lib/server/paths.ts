import { join } from 'path';

const DATA_DIR = join(process.cwd(), 'data');

export { DATA_DIR };
export const LEDGER_FILE = join(DATA_DIR, 'journal.ledger');
export const LEDGER_DIR = join(DATA_DIR, 'ledger');
export const RULES_FILE = join(DATA_DIR, 'rules.rules');
export const BACKUP_DIR = join(DATA_DIR, 'backups');
