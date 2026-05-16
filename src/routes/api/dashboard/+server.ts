import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getAppState } from '$lib/server/app-state';
import { getDashboardData } from '$lib/server/db';

export const GET: RequestHandler = async ({ url }) => {
	const { db } = getAppState();
	const months = Number(url.searchParams.get('months') || '6');
	const data = getDashboardData(db, months);
	return json(data);
};