import Papa from 'papaparse';
import type { BankProfile, ImportRow } from '$lib/types';

function parseIndianDate(dateStr: string, format: string): string {
	const parts = dateStr.split('/');
	if (parts.length === 3) {
		const [day, month, year] = parts;
		return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
	}
	return dateStr;
}

function toPaisa(value: string | undefined): number | undefined {
	if (!value || value.trim() === '') return undefined;
	const num = parseFloat(value.replace(/,/g, ''));
	if (isNaN(num)) return undefined;
	return Math.round(num * 100);
}

export function parseCsv(csvContent: string, profile: BankProfile): ImportRow[] {
	const result = Papa.parse(csvContent, {
		header: true,
		skipEmptyLines: true,
		transformHeader: (h: string) => h.trim()
	});

	return result.data
		.map((row: any) => {
			const dateRaw = profile.dateColumn ? row[profile.dateColumn]?.trim() : undefined;
			const payee = profile.descriptionColumn ? row[profile.descriptionColumn]?.trim() : undefined;
			if (!dateRaw || !payee) return null;

			return {
				date: parseIndianDate(dateRaw, profile.dateFormat),
				payee,
				debit: profile.debitColumn ? toPaisa(row[profile.debitColumn]) : undefined,
				credit: profile.creditColumn ? toPaisa(row[profile.creditColumn]) : undefined,
				reference: profile.referenceColumn ? row[profile.referenceColumn]?.trim() : undefined,
				raw: row
			} as ImportRow;
		})
		.filter((row): row is ImportRow => row !== null && row.date !== '');
}
