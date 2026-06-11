import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';

export interface PdfExtractResult {
	columns: string[];
	rows: string[][];
	totalRows: number;
	error?: string;
}

interface TextItemWithPosition {
	str: string;
	x: number;
	y: number;
	width: number;
	height: number;
}

const WORD_SPACE_TOLERANCE = 0.5;

/**
 * Transform an (x, y) coordinate by a PDF transformation matrix.
 * PDF transform: [a, b, c, d, e, f] where [x', y', 1] = [x, y, 1] * [[a,b,0],[c,d,0],[e,f,1]]
 */
function transform(x: number, y: number, tm: number[]): [number, number] {
	const [a, b, c, d, e, f] = tm;
	const xt = x * a + y * c + e;
	const yt = x * b + y * d + f;
	return [xt, yt];
}

/**
 * Merge adjacent text items in a row into cells.
 * Items whose x-position is within WORD_SPACE_TOLERANCE of the previous item's
 * right edge are merged into the same cell.
 */
function makeRow(cells: TextItemWithPosition[]): string[] {
	const row: string[] = [];
	let lastCell: TextItemWithPosition | undefined;
	for (const cell of cells) {
		if (
			lastCell !== undefined &&
			Math.abs(cell.x - (lastCell.x + lastCell.width)) < WORD_SPACE_TOLERANCE
		) {
			row[row.length - 1] += cell.str;
		} else {
			row.push(cell.str);
		}
		lastCell = cell;
	}
	return row;
}

/**
 * Convert a column index to a spreadsheet-style label: 0→A, 1→B, 25→Z, 26→AA, etc.
 */
function columnLabel(index: number): string {
	let label = '';
	let i = index;
	while (i >= 0) {
		label = String.fromCharCode(65 + (i % 26)) + label;
		i = Math.floor(i / 26) - 1;
	}
	return label;
}

/**
 * Extract tabular data from a PDF bank statement using position-based text extraction.
 * Groups text items into rows by y-coordinate proximity, sorts by x within each row.
 */
export async function extractPdfTable(
	buffer: Buffer,
	password?: string
): Promise<PdfExtractResult> {
	let doc: any;
	try {
		const data = new Uint8Array(buffer);
		const loadOptions: any = { data, verbosity: 0 };
		if (password) {
			loadOptions.password = password;
		}
		const loadingTask = pdfjs.getDocument(loadOptions);
		doc = await loadingTask.promise;
	} catch (e: any) {
		const msg = String(e?.message || e);
		if (
			msg.includes('password') ||
			msg.includes('encrypted') ||
			msg.includes('Password') ||
			msg.includes('No password given')
		) {
			return {
				columns: [],
				rows: [],
				totalRows: 0,
				error: 'PDF is password-protected. Please provide the correct password.'
			};
		}
		return { columns: [], rows: [], totalRows: 0, error: 'Failed to read PDF file: ' + msg };
	}

	const allRows: string[][] = [];
	let currentRowItems: TextItemWithPosition[] = [];
	let currentY: number | undefined;

	for (let pageNum = 1; pageNum <= doc.numPages; pageNum++) {
		const page = await doc.getPage(pageNum);
		const textContent = await page.getTextContent();

		// Flush previous page's row
		if (currentRowItems.length > 0) {
			allRows.push(makeRow(currentRowItems));
			currentRowItems = [];
			currentY = undefined;
		}

		// Extract positioned text items
		const items: TextItemWithPosition[] = (textContent.items as any[])
			.filter((item: any) => item.str && item.str.trim() !== '' && item.width > 0 && item.height > 0)
			.map((item: any) => {
				const [left, top] = transform(0, 0, item.transform);
				return {
					str: item.str,
					x: left,
					y: top,
					width: item.width,
					height: item.height
				};
			});

		if (items.length === 0) continue;

		// Calculate y-tolerance: half the minimum item height (clamped to 0.001)
		const minHeight = Math.max(Math.min(...items.map(item => item.height)), 0.001);
		const yTolerance = minHeight / 2;

		// Sort: primary by y descending (top of page first), secondary by x ascending
		items.sort((a, b) => {
			if (a.y >= b.y + yTolerance) return -1;
			if (a.y < b.y - yTolerance) return 1;
			if (a.x < b.x) return -1;
			if (a.x > b.x) return 1;
			return 0;
		});

		// Group into rows
		for (const item of items) {
			if (
				currentY === undefined ||
				item.y < currentY - yTolerance ||
				item.y >= currentY + yTolerance
			) {
				if (currentRowItems.length > 0) {
					allRows.push(makeRow(currentRowItems));
				}
				currentRowItems = [item];
				currentY = item.y;
			} else {
				currentRowItems.push(item);
			}
		}
	}

	// Flush final row
	if (currentRowItems.length > 0) {
		allRows.push(makeRow(currentRowItems));
	}

	if (allRows.length === 0) {
		return {
			columns: [],
			rows: [],
			totalRows: 0,
			error: 'No text content found in PDF.'
		};
	}

	// Determine max column count and generate labels
	const maxCols = Math.max(...allRows.map(r => r.length));
	const columns = Array.from({ length: maxCols }, (_, i) => columnLabel(i));

	// Pad rows that have fewer columns than max
	for (const row of allRows) {
		while (row.length < maxCols) row.push('');
	}

	return { columns, rows: allRows, totalRows: allRows.length };
}
