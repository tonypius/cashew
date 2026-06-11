import Handlebars from 'handlebars';

/**
 * Convert a spreadsheet-style column label to a 0-based index.
 * A → 0, B → 1, Z → 25, AA → 26, AB → 27, etc.
 */
export function columnToIndex(label: string): number {
	let index = 0;
	for (let i = 0; i < label.length; i++) {
		const ch = label.charCodeAt(i);
		if (ch >= 65 && ch <= 90) {
			index = index * 26 + (ch - 65 + 1);
		} else if (ch >= 97 && ch <= 122) {
			index = index * 26 + (ch - 97 + 1);
		}
	}
	return index - 1;
}

const MONTHS: Record<string, number> = {
	jan: 1, january: 1,
	feb: 2, february: 2,
	mar: 3, march: 3,
	apr: 4, april: 4,
	may: 5,
	jun: 6, june: 6,
	jul: 7, july: 7,
	aug: 8, august: 8,
	sep: 9, september: 9,
	sept: 9,
	oct: 10, october: 10,
	nov: 11, november: 11,
	dec: 12, december: 12
};

function pad2(n: number): string {
	return String(n).padStart(2, '0');
}

/**
 * Register all Handlebars helpers for PDF import template processing.
 * Call with a Handlebars instance created via Handlebars.create().
 */
function indexToColumnLabel(index: number): string {
	let label = '';
	let i = index;
	while (i >= 0) {
		label = String.fromCharCode(65 + (i % 26)) + label;
		i = Math.floor(i / 26) - 1;
	}
	return label;
}

export function registerHelpers(hbs: typeof Handlebars): void {
	// ---- Date helpers ----

	hbs.registerHelper('isDate', (str: string) => {
		if (!str || typeof str !== 'string') return false;
		// Delimiter-based dates: d/m/y, d-m-y, d.m.y (and year-first variants)
		if (/\d{1,4}[\/\-\.]\d{1,2}[\/\-\.]\d{1,4}/.test(str)) return true;
		// Space-delimited with month names: 07 Jan 26, 7 January 2026
		if (/\d{1,2}\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\w*\s+\d{2,4}/i.test(str))
			return true;
		return false;
	});

	hbs.registerHelper('date', (str: string) => {
		if (!str || typeof str !== 'string') return '';

		str = str.trim();

		// Already ISO: 2026-01-07
		if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;

		// DD Mon YY or DD Mon YYYY (e.g., "07 Jan 26" → "2026-01-07")
		const monMatch = str.match(
			/^(\d{1,2})\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\w*\s+(\d{2,4})$/i
		);
		if (monMatch) {
			const day = parseInt(monMatch[1], 10);
			const month = MONTHS[monMatch[2].toLowerCase().substring(0, 3)];
			let year = parseInt(monMatch[3], 10);
			if (year < 100) year += 2000;
			return `${year}-${pad2(month)}-${pad2(day)}`;
		}

		// Delimiter-based dates
		const parts = str.split(/[\/\-\.]/);
		if (parts.length === 3) {
			const a = parseInt(parts[0], 10);
			const b = parseInt(parts[1], 10);
			const c = parseInt(parts[2], 10);

			if (a > 31) {
				// YYYY/MM/DD
				return `${a}-${pad2(b)}-${pad2(c)}`;
			}
			// DD/MM/YYYY
			if (c > 31) {
				return `${c}-${pad2(b)}-${pad2(a)}`;
			}
			// Ambiguous — assume DD/MM/YY
			const year = c < 100 ? c + 2000 : c;
			return `${year}-${pad2(b)}-${pad2(a)}`;
		}

		return '';
	});

	// ---- Text helpers ----

	hbs.registerHelper(
		'textRange',
		function (this: any, startCol: string, endCol: string) {
			const row: Record<string, string> | undefined = this.ROW;
			if (!row) return '';
			const startIdx = columnToIndex(startCol);
			const endIdx = columnToIndex(endCol);
			const parts: string[] = [];
			for (let i = startIdx; i <= endIdx; i++) {
				const label = indexToColumnLabel(i);
				const val = (row as any)[label];
				if (val && String(val).trim()) {
					parts.push(String(val).trim());
				}
			}
			return parts.join(' ');
		}
	);

	hbs.registerHelper('trim', (str: string) => {
		if (typeof str !== 'string') return String(str ?? '');
		return str.trim();
	});

	hbs.registerHelper('replace', (str: string, search: string, replacement: string) => {
		if (typeof str !== 'string') return String(str ?? '');
		try {
			return str.replace(new RegExp(search, 'g'), replacement);
		} catch {
			return str;
		}
	});

	hbs.registerHelper('toLowerCase', (str: string) => {
		if (typeof str !== 'string') return String(str ?? '');
		return str.toLowerCase();
	});

	hbs.registerHelper('toUpperCase', (str: string) => {
		if (typeof str !== 'string') return String(str ?? '');
		return str.toUpperCase();
	});

	hbs.registerHelper('capitalize', (str: string) => {
		if (typeof str !== 'string' || str.length === 0) return String(str ?? '');
		return str.charAt(0).toUpperCase() + str.slice(1);
	});

	hbs.registerHelper('isBlank', (str: string) => {
		if (str === null || str === undefined) return true;
		return typeof str === 'string' && str.trim() === '';
	});

	// ---- Regex helpers ----

	hbs.registerHelper('regexpMatch', (str: string, pattern: string, options: any) => {
		if (typeof str !== 'string') return '';
		const group = options?.hash?.group ?? 0;
		try {
			const re = new RegExp(pattern);
			const match = re.exec(str);
			if (match && match[group] !== undefined) return match[group];
		} catch {
			// Invalid pattern
		}
		return '';
	});

	hbs.registerHelper('regexpTest', (str: string, pattern: string) => {
		if (typeof str !== 'string') return false;
		try {
			return new RegExp(pattern).test(str);
		} catch {
			return false;
		}
	});

	// ---- Amount helper ----

	hbs.registerHelper('amount', (str: string) => {
		if (!str || typeof str !== 'string') return '';
		// Remove commas
		let cleaned = str.replace(/,/g, '');
		// Strip Cr/Dr/C/D suffixes
		cleaned = cleaned.replace(/\s*(Cr|Dr|C|D)\s*$/i, '');
		// Extract first number
		const match = cleaned.match(/-?[\d.]+/);
		if (!match) return '';
		return parseFloat(match[0]).toFixed(2);
	});

	// ---- Logical helpers ----

	hbs.registerHelper('eq', (a: any, b: any) => a === b);
	hbs.registerHelper('ne', (a: any, b: any) => a !== b);
	hbs.registerHelper('and', (a: any, b: any) => !!(a && b));
	hbs.registerHelper('or', (a: any, b: any) => !!(a || b));
	hbs.registerHelper('not', (a: any) => !a);

	// ---- Utility helpers ----

	hbs.registerHelper('negate', (num: any) => {
		const n = parseFloat(String(num ?? 0));
		return (-n).toFixed(2);
	});

	// ---- Lookup helpers ----

	hbs.registerHelper(
		'findAbove',
		function (this: any, col: string, pattern: string) {
			const rows: string[][] = this.ROWS;
			const rowIdx: number = this.ROW_INDEX;
			if (!rows || rowIdx === undefined) return '';
			const colIdx = columnToIndex(col);
			try {
				const re = new RegExp(pattern);
				for (let i = rowIdx - 1; i >= 0; i--) {
					const val = rows[i]?.[colIdx];
					if (val && re.test(val)) return val;
				}
			} catch {
				// Invalid pattern
			}
			return '';
		}
	);

	hbs.registerHelper(
		'findBelow',
		function (this: any, col: string, pattern: string) {
			const rows: string[][] = this.ROWS;
			const rowIdx: number = this.ROW_INDEX;
			if (!rows || rowIdx === undefined) return '';
			const colIdx = columnToIndex(col);
			try {
				const re = new RegExp(pattern);
				for (let i = rowIdx + 1; i < rows.length; i++) {
					const val = rows[i]?.[colIdx];
					if (val && re.test(val)) return val;
				}
			} catch {
				// Invalid pattern
			}
			return '';
		}
	);
}

