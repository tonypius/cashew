import Database from 'better-sqlite3';
import { initDb, hydrateFromParsed } from './db';
import { parseLedger, parseLedgerContentDirect, rebuildLedger } from './ledger';
import { parseRules } from './rules';
import { LEDGER_FILE, RULES_FILE } from '$lib/server/paths';
import { readFileSync, existsSync } from 'fs';
import type { Rule, Transaction } from '$lib/types';

interface ParsedTxn extends Transaction {
	metadata?: Record<string, string>;
}

let db: Database.Database | null = null;
let rules: Rule[] = [];

function migrateIfNeeded(): void {
	if (!existsSync(LEDGER_FILE)) return;
	const content = readFileSync(LEDGER_FILE, 'utf-8');

	// If the file already has include directives and no transaction lines, it's migrated
	const hasIncludes = /^include\s+/m.test(content);
	const hasTxnLines = /^\d{4}[\/\-]\d{2}/m.test(content);

	if (hasIncludes && !hasTxnLines) return; // already split

	if (hasTxnLines) {
		// Single-file mode — parse and rebuild into month files
		const txns = parseLedgerContentDirect(content);
		if (txns.length > 0) {
			rebuildLedger(LEDGER_FILE, txns);
		}
	}
}

export function getAppState(): { db: Database.Database; rules: Rule[] } {
	if (!db) {
		migrateIfNeeded();
		db = initDb();
		const txns = parseLedger(LEDGER_FILE) as ParsedTxn[];
		rules = parseRules(RULES_FILE);
		hydrateFromParsed(db, txns, rules);
	}
	return { db, rules };
}

export function refreshRules(): Rule[] {
	const { db: d } = getAppState();
	rules = parseRules(RULES_FILE);
	d.prepare('DELETE FROM rules_cache').run();
	const insert = d.prepare('INSERT INTO rules_cache (pattern, account, priority) VALUES (?, ?, ?)');
	for (const rule of rules) {
		insert.run(rule.pattern, rule.account, rule.priority);
	}
	return rules;
}

export function rehydrateDb(): void {
	if (db) {
		db.close();
	}
	db = initDb();
	const txns = parseLedger(LEDGER_FILE) as ParsedTxn[];
	rules = parseRules(RULES_FILE);
	hydrateFromParsed(db, txns, rules);
}
