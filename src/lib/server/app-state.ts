import Database from 'better-sqlite3';
import { initDb, hydrateFromParsed } from './db';
import { parseLedger } from './ledger';
import { parseRules } from './rules';
import { LEDGER_FILE, RULES_FILE } from '$lib/server/paths';
import type { Rule, Transaction } from '$lib/types';

interface ParsedTxn extends Transaction {
	metadata?: Record<string, string>;
}

let db: Database.Database | null = null;
let rules: Rule[] = [];

export function getAppState(): { db: Database.Database; rules: Rule[] } {
	if (!db) {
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
