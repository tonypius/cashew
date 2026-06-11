import Handlebars from 'handlebars';
import { registerHelpers } from './template-helpers';

export interface RenderResult {
	output: string;
	matchedRows: number;
	errors: { row: number; message: string }[];
}

/**
 * Render extracted PDF rows through a Handlebars template.
 * Each row becomes a context with ROW, ROWS, ROW_INDEX, COLUMNS.
 * The template outputs ledger-format text for matching rows.
 */
export function renderTemplate(
	templateSource: string,
	columns: string[],
	rows: string[][],
): RenderResult {
	const hbs = Handlebars.create();
	registerHelpers(hbs);

	let compiled: Handlebars.TemplateDelegate;
	try {
		compiled = hbs.compile(templateSource);
	} catch (e: any) {
		return {
			output: '',
			matchedRows: 0,
			errors: [{ row: 0, message: `Template syntax error: ${e.message}` }]
		};
	}

	// Convert rows to ROW objects
	const rowObjects: Record<string, string>[] = rows.map(row => {
		const obj: Record<string, string> = {};
		columns.forEach((col, i) => {
			obj[col] = row[i] || '';
		});
		return obj;
	});

	const outputLines: string[] = [];
	const errors: { row: number; message: string }[] = [];
	let matchedRows = 0;

	for (let i = 0; i < rowObjects.length; i++) {
		const context = {
			ROW: rowObjects[i],
			ROWS: rowObjects,
			ROW_INDEX: i,
			COLUMNS: columns,
		};

		try {
			const result = compiled(context);
			const trimmed = result.trim();
			if (trimmed) {
				outputLines.push(trimmed);
				matchedRows++;
			}
		} catch (e: any) {
			errors.push({ row: i + 1, message: `Template render error: ${e.message}` });
		}
	}

	return {
		output: outputLines.join('\n'),
		matchedRows,
		errors
	};
}

/**
 * Parse rendered ledger text into transaction objects.
 * Expected format per transaction block (separated by blank lines):
 *
 *   DATE PAYEE
 *       ACCOUNT    AMOUNT COMMODITY
 *       ACCOUNT
 *
 * The amount on the first posting determines debit/credit direction.
 */
export function parseRenderedOutput(
	output: string,
	toPaisa: (v: string) => number | undefined
): { date: string; payee: string; debit?: number; credit?: number; reference?: string; raw: Record<string, string> }[] {
	const transactions: { date: string; payee: string; debit?: number; credit?: number; reference?: string; raw: Record<string, string> }[] = [];
	const lines = output.split('\n');

	// Parse by scanning for date-prefixed lines as transaction headers
	// Accumulate posting lines between headers
	let currentDate = '';
	let currentPayee = '';
	let currentPostings: string[] = [];

	function flushTransaction() {
		if (!currentDate || !currentPayee) return;

		let debit: number | undefined;
		let credit: number | undefined;

		for (const line of currentPostings) {
			const amountMatch = line.match(/(-?[\d,]+\.?\d*)\s+(INR|USD|EUR|GBP)?\s*$/);
			if (amountMatch) {
				const amountVal = toPaisa(amountMatch[1]);
				if (amountVal != null) {
					if (amountVal > 0) {
						debit = amountVal;
					} else if (amountVal < 0) {
						credit = Math.abs(amountVal);
					}
					break;
				}
			}
		}

		if (debit || credit) {
			transactions.push({ date: currentDate, payee: currentPayee, debit, credit, raw: {} });
		}
	}

	for (const rawLine of lines) {
		const line = rawLine.trim();
		if (!line) continue;

		// Check if this is a new transaction header: YYYY-MM-DD followed by payee
		const headerMatch = line.match(/^(\d{4}-\d{2}-\d{2})\s+(.*)/);
		if (headerMatch) {
			// Flush previous transaction
			flushTransaction();
			currentDate = headerMatch[1];
			currentPayee = headerMatch[2].trim();
			currentPostings = [];
		} else {
			// It's a posting line (indented or not)
			currentPostings.push(line);
		}
	}

	// Flush the last transaction
	flushTransaction();

	return transactions;
}
