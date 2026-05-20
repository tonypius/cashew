import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getAppState } from '$lib/server/app-state';
import { getProjectionsData } from '$lib/server/analytics';

export const GET: RequestHandler = async () => {
	const { db } = getAppState();
	return json(getProjectionsData(db));
};