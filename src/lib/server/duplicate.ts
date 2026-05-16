import { createHash } from 'crypto';

export function computeHash(
	date: string,
	amount: number,
	payee: string,
	account: string
): string {
	const normalized = `${date}:${amount}:${payee.toLowerCase().trim()}:${account}`;
	return createHash('sha256').update(normalized).digest('hex').slice(0, 16);
}
