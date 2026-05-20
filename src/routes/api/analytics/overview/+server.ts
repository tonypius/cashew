import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getAppState } from '$lib/server/app-state';
import { getOverviewData } from '$lib/server/analytics';
import type { DateRange } from '$lib/server/analytics';

export const GET: RequestHandler = async ({ url }) => {
	const { db } = getAppState();
	const range = (url.searchParams.get('range') || '1Y') as DateRange;
	const fy = url.searchParams.get('fy') ? Number(url.searchParams.get('fy')) : undefined;
	return json(getOverviewData(db, range, fy));
};