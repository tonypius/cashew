export interface Transaction {
	id: number;
	date: string;
	payee: string;
	note?: string;
	state: 'cleared' | 'pending' | 'uncleared';
	code?: string;
	postings: Posting[];
	metadata?: Record<string, any>;
}

export interface Posting {
	account: string;
	amount: number; // paisa (INR * 100)
	commodity: string;
	note?: string;
}

export interface ImportRow {
	date: string;
	payee: string;
	debit?: number;
	credit?: number;
	reference?: string;
	raw: Record<string, string>;
}

export interface BankProfile {
	name: string;
	dateColumn?: string;
	descriptionColumn?: string;
	debitColumn?: string;
	creditColumn?: string;
	referenceColumn?: string;
	dateFormat: string;
	account: string;
}

export interface Rule {
	id: number;
	pattern: string;
	account: string;
	priority: number;
}

export interface Account {
	id: number;
	name: string;
	type: 'asset' | 'liability' | 'income' | 'expense';
}

export interface ImportResult {
	transactions: ImportRow[];
	duplicates: number;
}

export interface ConfirmResult {
	categorized: number;
	review: number;
	rulesGenerated: number;
}

export interface StatsResult {
	totalTransactions: number;
	totalAccounts: number;
	uncategorized: number;
	dateRange: { from: string | null; to: string | null };
}

export interface PdfTemplate {
	name: string;
	password: string;
	account: string;
	columnMapping: {
		date: string;          // "A" or "A-C" (range)
		description: string;   // "B" or "B-E" (range)
		debit: string;         // "C" or ""
		credit: string;        // "D" or ""
		amount: string;        // "C" or "C-D" (range)
		reference: string;     // "E" or ""
	};
	dateFormat: string;
	skipRows: number;
	rowFilter: string;       // regex pattern, e.g. "^\d{1,2}\s" — empty means accept all
	tags: string;
}
