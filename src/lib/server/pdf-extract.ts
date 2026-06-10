import { PDFParse } from 'pdf-parse';

export interface PdfExtractResult {
	columns: string[];
	rows: string[][];
	totalRows: number;
	error?: string;
}

/**
 * Extract tabular data from a PDF bank statement.
 * Detects rows starting with date patterns and splits by consecutive whitespace.
 */
export async function extractPdfTable(
	buffer: Buffer,
	password?: string
): Promise<PdfExtractResult> {
	let pdfText: string;
	try {
		const parser = new PDFParse({
			data: new Uint8Array(buffer),
			password: password || '',
			verbosity: 0
		});
		const textResult = await parser.getText();
		pdfText = textResult.text;
		await parser.destroy();
	} catch (e: any) {
		const msg = String(e?.message || e);
		if (msg.includes('password') || msg.includes('encrypted') || msg.includes('Password')) {
			return { columns: [], rows: [], totalRows: 0, error: 'PDF is password-protected. Please provide the correct password.' };
		}
		return { columns: [], rows: [], totalRows: 0, error: 'Failed to read PDF file: ' + msg };
	}

	// Split into lines and clean up
	const lines = pdfText
		.split(/\r?\n/)
		.map(l => l.trim())
		.filter(Boolean);

	// Detect transaction rows: lines starting with a date pattern
	// Supports: DD/MM/YYYY, DD-MM-YYYY, DD.MM.YYYY, DD/MM/YY
	// Also: DD Mon YY, DD Mon YYYY (e.g. "07 Jan 26", "27 Dec 2025")
	const datePattern = /^\d{1,2}[\/\-.]\d{1,2}[\/\-.]\d{2,4}|^\d{1,2}\s+[A-Za-z]{3}\s+\d{2,4}/;

	// Regex to extract structured fields from a single-space transaction line
	// Captures: date, description, amount, optional debit/credit indicator
	const structuredPattern = /^(\d{1,2}[\s\/\-.]\d{1,2}[\s\/\-.]\d{2,4}|\d{1,2}\s+[A-Za-z]{3}\s+\d{2,4})\s+(.+?)\s+([\d,]+\.\d{2})\s*([CcDd][Rr]?)?\s*$/;

	const rows: string[][] = [];
	for (const line of lines) {
		if (!datePattern.test(line)) continue;

		// First try splitting by 2+ consecutive spaces (well-formatted PDFs)
		const spacedCols = line.split(/\s{2,}/).map(c => c.trim()).filter(Boolean);
		if (spacedCols.length >= 3) {
			rows.push(spacedCols);
			continue;
		}

		// Fall back to structured regex extraction (single-space PDFs)
		const match = line.match(structuredPattern);
		if (match) {
			const date = match[1].trim();
			const description = match[2].trim();
			const amount = match[3].trim();
			const indicator = match[4]?.trim() || '';
			rows.push(indicator ? [date, description, amount, indicator] : [date, description, amount]);
		}
	}

	if (rows.length === 0) {
		return { columns: [], rows: [], totalRows: 0, error: 'No transaction rows detected. The PDF may use an unsupported layout.' };
	}

	// Determine max column count
	const maxCols = Math.max(...rows.map(r => r.length));
	const columns = Array.from({ length: maxCols }, (_, i) => `Column ${i + 1}`);

	return { columns, rows, totalRows: rows.length };
}
