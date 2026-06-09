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
	// Supports: DD/MM/YYYY, DD-MM-YYYY, DD.MM.YYYY, DD/MM/YY, DD-Mon-YYYY
	const datePattern = /^\d{1,2}[\/\-.]\d{1,2}[\/\-.]\d{2,4}/;

	const rows: string[][] = [];
	for (const line of lines) {
		if (datePattern.test(line)) {
			// Split by 2+ consecutive spaces (preserves single-space description text)
			const cols = line.split(/\s{2,}/).map(c => c.trim()).filter(Boolean);
			if (cols.length >= 2) {
				rows.push(cols);
			}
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
