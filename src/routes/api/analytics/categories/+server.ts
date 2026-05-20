import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getAppState } from '$lib/server/app-state';
import { getCategoriesData } from '$lib/server/analytics';

export const GET: RequestHandler = async ({ url }) => {
	const { db } = getAppState();
	const range = url.searchParams.get('range') || '6M';
	const fy = url.searchParams.get('fy') || undefined;
	return json(getCategoriesData(db, range, fy));
};