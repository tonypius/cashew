import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getAppState } from '$lib/server/app-state';
import { detectAnomalies } from '$lib/server/anomalies';

export const GET: RequestHandler = async () => {
	const { db } = getAppState();
	const anomalies = detectAnomalies(db);
	return json({ anomalies });
};
