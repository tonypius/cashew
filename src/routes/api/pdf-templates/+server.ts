import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { loadTemplates, addTemplate, updateTemplate, deleteTemplate } from '$lib/server/pdf-templates';
import type { PdfTemplate } from '$lib/types';

export const GET: RequestHandler = async () => {
	return json(loadTemplates());
};

export const POST: RequestHandler = async ({ request }) => {
	const template = await request.json() as PdfTemplate;
	if (!template.name) {
		return json({ error: 'Template name is required' }, { status: 400 });
	}
	const ok = addTemplate(template);
	if (!ok) {
		return json({ error: 'Template with this name already exists' }, { status: 409 });
	}
	return json({ success: true });
};

export const PUT: RequestHandler = async ({ request }) => {
	const { name, template } = await request.json() as { name: string; template: PdfTemplate };
	if (!name || !template) {
		return json({ error: 'Name and template are required' }, { status: 400 });
	}
	const ok = updateTemplate(name, template);
	if (!ok) {
		return json({ error: 'Template not found' }, { status: 404 });
	}
	return json({ success: true });
};

export const DELETE: RequestHandler = async ({ request }) => {
	const { name } = await request.json() as { name: string };
	if (!name) {
		return json({ error: 'Name is required' }, { status: 400 });
	}
	const ok = deleteTemplate(name);
	if (!ok) {
		return json({ error: 'Template not found' }, { status: 404 });
	}
	return json({ success: true });
};