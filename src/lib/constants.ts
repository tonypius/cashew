import type { BankProfile } from '$lib/types';

export const BANK_PROFILES: BankProfile[] = [
	{
		name: 'HDFC Debit',
		dateColumn: 'Date',
		descriptionColumn: 'Narration',
		debitColumn: 'Withdrawal Amt.',
		creditColumn: 'Deposit Amt.',
		referenceColumn: 'Chq./Ref.No.',
		dateFormat: 'dd/MM/yyyy',
		account: 'Assets:Bank:HDFC'
	},
	{
		name: 'ICICI Credit Card',
		dateColumn: 'Date',
		descriptionColumn: 'Description',
		debitColumn: 'Debit',
		creditColumn: 'Credit',
		dateFormat: 'dd/MM/yyyy',
		account: 'Liabilities:Credit Card:ICICI'
	},
	{
		name: 'SBI Account',
		dateColumn: 'Txn Date',
		descriptionColumn: 'Description',
		debitColumn: 'Debit',
		creditColumn: 'Credit',
		referenceColumn: 'Ref No./Cheque No.',
		dateFormat: 'dd/MM/yyyy',
		account: 'Assets:Bank:SBI'
	},
	{
		name: 'Custom',
		dateFormat: 'dd/MM/yyyy',
		account: 'Assets:Bank:Unknown'
	}
];

export const DEFAULT_ACCOUNTS = [
	'Assets:Bank:HDFC',
	'Assets:Bank:SBI',
	'Assets:Bank:ICICI',
	'Assets:Cash',
	'Liabilities:Credit Card:ICICI',
	'Income:Salary',
	'Income:Freelance',
	'Income:Interest',
	'Expenses:Food:Dining',
	'Expenses:Food:Groceries',
	'Expenses:Transport:Taxi',
	'Expenses:Transport:Fuel',
	'Expenses:Shopping:Electronics',
	'Expenses:Shopping:Groceries',
	'Expenses:Shopping:Clothing',
	'Expenses:Utilities:Phone',
	'Expenses:Utilities:Electricity',
	'Expenses:Rent',
	'Equity:Opening Balances'
];

export function getAccountType(name: string): 'asset' | 'liability' | 'income' | 'expense' {
	if (name.startsWith('Assets')) return 'asset';
	if (name.startsWith('Liabilities')) return 'liability';
	if (name.startsWith('Income')) return 'income';
	if (name.startsWith('Expenses')) return 'expense';
	return 'asset';
}
