import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { execFile } from 'child_process';
import { writeFileSync, unlinkSync } from 'fs';
import { join } from 'path';
import Papa from 'papaparse';
import { loadSettings } from '$lib/server/ollama';

export const POST: RequestHandler = async ({ request }) => {
	const formData = await request.formData();
	const file = formData.get('file') as File;
	const password = formData.get('password') as string | null;

	if (!file) {
		return json({ error: 'Missing file' }, { status: 400 });
	}

	// Verify it's a PDF
	const buffer = Buffer.from(await file.arrayBuffer());
	const isPdf = buffer[0] === 0x25 && buffer[1] === 0x50 && buffer[2] === 0x44 && buffer[3] === 0x46;
	if (!isPdf) {
		return json({ error: 'File is not a PDF' }, { status: 400 });
	}

	// Write to temp file
	const tmpPath = join(process.cwd(), 'data', `upload_${Date.now()}.pdf`);
	writeFileSync(tmpPath, buffer);

	// Get password from settings if not provided
	const settings = loadSettings();
	const pdfPassword = password || settings.pdfPassword || '';

	try {
		// Extract tables using Python/Docling
		const csvContent = await new Promise<string>((resolve, reject) => {
			const args = [join(process.cwd(), 'scripts', 'pdf-extract.py'), tmpPath];
			if (pdfPassword) {
				args.push('--password', pdfPassword);
			}

			execFile('python3', args, { timeout: 60000, maxBuffer: 10 * 1024 * 1024 }, (error, stdout, stderr) => {
				// Cleanup temp file
				try { unlinkSync(tmpPath); } catch {}

				if (error) {
					reject(new Error(stderr || error.message));
					return;
				}
				resolve(stdout);
			});
		});

		if (!csvContent.trim()) {
			return json({ error: 'No tables found in PDF' }, { status: 400 });
		}

		// Parse the extracted CSV using same logic as CSV import
		const parseResult = Papa.parse(csvContent, {
			header: true,
			skipEmptyLines: true,
			transformHeader: (h: string) => h.trim()
		});

		const columns = parseResult.meta.fields || [];
		const sampleRows = parseResult.data.slice(0, 5);

		return json({
			columns,
			sampleRows,
			autoMapping: null,
			totalRows: parseResult.data.length
		});
	} catch (e) {
		// Cleanup temp file on error
		try { unlinkSync(tmpPath); } catch {}

		const message = String(e);
		if (message.includes('No module named')) {
			return json({ error: 'PDF extraction dependencies not installed. Run: pip install pypdf docling pandas' }, { status: 500 });
		}
		if (message.includes('No tables found')) {
			return json({ error: 'No tables found in PDF. The file may not contain structured table data.' }, { status: 400 });
		}
		return json({ error: `PDF extraction failed: ${message}` }, { status: 500 });
	}
};
