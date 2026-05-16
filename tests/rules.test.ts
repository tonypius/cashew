import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { writeFileSync, mkdirSync, rmSync } from 'fs';
import { parseRules, matchRule, generateRule, appendRule } from '$lib/server/rules';

const TEST_DIR = 'data/test-rules';
const TEST_FILE = `${TEST_DIR}/rules.rules`;

beforeEach(() => {
	mkdirSync(TEST_DIR, { recursive: true });
});

afterEach(() => {
	rmSync(TEST_DIR, { recursive: true, force: true });
});

describe('parseRules', () => {
	it('parses rule file into rule objects', () => {
		const content = `; Rules
swiggy|zomato        Expenses:Food:Dining
uber(?!.*eats)       Expenses:Transport:Taxi
`;
		writeFileSync(TEST_FILE, content);
		const rules = parseRules(TEST_FILE);
		expect(rules).toHaveLength(2);
		expect(rules[0].pattern).toBe('swiggy|zomato');
		expect(rules[0].account).toBe('Expenses:Food:Dining');
	});

	it('skips comments and blank lines', () => {
		const content = `; comment

salary    Income:Salary
`;
		writeFileSync(TEST_FILE, content);
		const rules = parseRules(TEST_FILE);
		expect(rules).toHaveLength(1);
	});
});

describe('matchRule', () => {
	it('matches a payee to an account', () => {
		writeFileSync(TEST_FILE, 'swiggy|zomato    Expenses:Food:Dining\n');
		const rules = parseRules(TEST_FILE);
		const result = matchRule('SWIGGY ORDER #123', rules);
		expect(result).toBe('Expenses:Food:Dining');
	});

	it('returns null when no rule matches', () => {
		writeFileSync(TEST_FILE, 'swiggy    Expenses:Food:Dining\n');
		const rules = parseRules(TEST_FILE);
		const result = matchRule('Amazon India', rules);
		expect(result).toBeNull();
	});

	it('is case insensitive', () => {
		writeFileSync(TEST_FILE, 'swiggy    Expenses:Food:Dining\n');
		const rules = parseRules(TEST_FILE);
		const result = matchRule('SwIgGy', rules);
		expect(result).toBe('Expenses:Food:Dining');
	});
});

describe('generateRule', () => {
	it('generates a simple regex from a payee string', () => {
		const rule = generateRule('Swiggy', 'Expenses:Food:Dining');
		expect(rule.pattern).toBe('swiggy');
		expect(rule.account).toBe('Expenses:Food:Dining');
	});

	it('escapes special regex chars in payee', () => {
		const rule = generateRule('Amazon.in', 'Expenses:Shopping');
		expect(rule.pattern).toBe('amazon\\.in');
	});
});

describe('appendRule', () => {
	it('appends a new rule to the file', () => {
		writeFileSync(TEST_FILE, '; existing rules\n');
		appendRule(TEST_FILE, { pattern: 'flipkart', account: 'Expenses:Shopping' });
		const rules = parseRules(TEST_FILE);
		expect(rules).toHaveLength(1);
		expect(rules[0].pattern).toBe('flipkart');
	});
});
