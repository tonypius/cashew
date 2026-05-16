import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getAppState } from '$lib/server/app-state';
import { getAccounts } from '$lib/server/db';

export const GET: RequestHandler = async () => {
	const { db } = getAppState();
	const accounts = getAccounts(db);
	return json(accounts);
};
