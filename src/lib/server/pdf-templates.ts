import { readFileSync, writeFileSync, existsSync } from 'fs';
import { PDF_TEMPLATES_FILE } from './paths';
import type { PdfTemplate } from '$lib/types';

const DEFAULT_TEMPLATES: PdfTemplate[] = [];

export function loadTemplates(): PdfTemplate[] {
	if (!existsSync(PDF_TEMPLATES_FILE)) {
		writeFileSync(PDF_TEMPLATES_FILE, JSON.stringify(DEFAULT_TEMPLATES, null, 2));
		return [...DEFAULT_TEMPLATES];
	}
	try {
		const raw = readFileSync(PDF_TEMPLATES_FILE, 'utf-8');
		return JSON.parse(raw);
	} catch {
		return [];
	}
}

export function saveTemplates(templates: PdfTemplate[]): void {
	writeFileSync(PDF_TEMPLATES_FILE, JSON.stringify(templates, null, 2));
}

export function getTemplate(name: string): PdfTemplate | undefined {
	return loadTemplates().find(t => t.name === name);
}

export function addTemplate(template: PdfTemplate): boolean {
	const templates = loadTemplates();
	if (templates.find(t => t.name === template.name)) return false;
	templates.push(template);
	saveTemplates(templates);
	return true;
}

export function updateTemplate(name: string, template: PdfTemplate): boolean {
	const templates = loadTemplates();
	const idx = templates.findIndex(t => t.name === name);
	if (idx === -1) return false;
	templates[idx] = template;
	saveTemplates(templates);
	return true;
}

export function deleteTemplate(name: string): boolean {
	const templates = loadTemplates();
	const idx = templates.findIndex(t => t.name === name);
	if (idx === -1) return false;
	templates.splice(idx, 1);
	saveTemplates(templates);
	return true;
}
