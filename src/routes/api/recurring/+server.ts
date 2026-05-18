import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getAppState } from '$lib/server/app-state';
import { detectRecurring } from '$lib/server/recurring';

export const GET: RequestHandler = async () => {
	const { db } = getAppState();
	const recurring = detectRecurring(db);
	return json({ recurring });
};
