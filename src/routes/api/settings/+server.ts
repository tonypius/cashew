import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { loadSettings, saveSettings, isAvailable, listModels } from '$lib/server/ollama';

export const GET: RequestHandler = async () => {
	const settings = loadSettings();
	const connected = await isAvailable(settings.ollamaUrl);
	const models = connected ? await listModels(settings.ollamaUrl) : [];
	return json({ ...settings, connected, models });
};

export const PUT: RequestHandler = async ({ request }) => {
	const body = await request.json();
	const settings = saveSettings(body);
	return json(settings);
};
