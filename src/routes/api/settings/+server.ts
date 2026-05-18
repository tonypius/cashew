import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { loadSettings, saveSettings, isAvailable, listModels, getAIAccuracy } from '$lib/server/ollama';

export const GET: RequestHandler = async () => {
	const settings = loadSettings();
	let connected = false;
	let models: string[] = [];

	try {
		connected = await isAvailable(settings.ollamaUrl);
		if (connected) {
			models = await listModels(settings.ollamaUrl);
		}
	} catch {
		connected = false;
	}

	return json({ ...settings, connected, models, aiAccuracy: getAIAccuracy() });
};

export const PUT: RequestHandler = async ({ request }) => {
	const body = await request.json();
	const settings = saveSettings(body);
	return json(settings);
};
