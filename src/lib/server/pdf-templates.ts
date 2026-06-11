import { readFileSync, writeFileSync, existsSync } from 'fs';
import { PDF_TEMPLATES_FILE } from './paths';
import type { PdfTemplate } from '$lib/types';

/**
 * Built-in Handlebars templates ported from Paisa (github.com/ananthakumaran/paisa).
 * These provide a starting point for common Indian bank statement formats.
 * Users can customize them or create their own.
 */
const BUILT_IN_TEMPLATES: PdfTemplate[] = [
	{
		name: 'HDFC Account Statement (XLS)',
		password: '',
		account: 'Assets:Bank:HDFC',
		template: `{{#if (isDate ROW.A)}}
  {{date ROW.A}} {{ROW.B}}
  {{#if (or (eq (trim ROW.F) "0.00") (isBlank (trim ROW.F)))}}
    Expenses:Uncategorized      {{trim ROW.E}} INR
    Assets:Bank:HDFC
  {{else}}
    Assets:Bank:HDFC
    Income:Uncategorized        -{{trim ROW.F}} INR
  {{/if}}
{{/if}}`,
		tags: ''
	},
	{
		name: 'HDFC Account Statement (PDF)',
		password: '',
		account: 'Assets:Bank:HDFC',
		template: `{{#if (isDate ROW.A)}}
  {{date ROW.A}} {{ROW.B}}
  {{#if (eq (trim ROW.E) "0.00")}}
    Expenses:Uncategorized      {{trim ROW.D}} INR
    Assets:Bank:HDFC
  {{else}}
    Assets:Bank:HDFC                      {{trim ROW.E}} INR
    Income:Uncategorized
  {{/if}}
{{/if}}`,
		tags: ''
	},
	{
		name: 'ICICI Credit Card Statement',
		password: '',
		account: 'Liabilities:CreditCard:ICICI',
		template: `{{#if (isDate ROW.A)}}
  {{date ROW.A}} {{ROW.C}}
  {{#if (regexpTest ROW.G "CR")}}
    Income:Refund:CreditCard:ICICI    -{{ROW.F}} INR
  {{else}}
    Expenses:Uncategorized            {{ROW.F}} INR
  {{/if}}
    Liabilities:CreditCard:ICICI
{{/if}}`,
		tags: ''
	},
	{
		name: 'SBI Account Statement',
		password: '',
		account: 'Assets:Bank:SBI',
		template: `{{#if (isDate ROW.A)}}
  {{date ROW.A}} {{ROW.C}}
  {{#if (isBlank ROW.F)}}
    Expenses:Uncategorized      {{amount ROW.E}} INR
    Assets:Bank:SBI
  {{else}}
    Assets:Bank:SBI              {{amount ROW.F}} INR
    Income:Uncategorized
  {{/if}}
{{/if}}`,
		tags: ''
	},
	{
		name: 'SBI Credit Card Statement',
		password: '',
		account: 'Liabilities:CreditCard:SBI',
		template: `{{#if (isDate ROW.A)}}
  {{date ROW.A}} {{regexpMatch (textRange "B" "J") "(.*) [0-9,]+\\.\\d+\\s*(C|D)\\s*" group=1}}
  {{#if (eq (regexpMatch (textRange "B" "J") "(.*) [0-9,]+\\.\\d+\\s*(C|D)\\s*" group=2) "D")}}
    Expenses:Uncategorized      {{amount (regexpMatch (textRange "B" "J") "(.*) ([0-9,]+\\.\\d+\\s*(C|D))\\s*" group=2)}} INR
  {{else}}
    Income:Refund:CreditCard:SBI    -{{amount (regexpMatch (textRange "B" "J") "(.*) ([0-9,]+\\.\\d+\\s*(C|D))\\s*" group=2)}} INR
  {{/if}}
  Liabilities:CreditCard:SBI
{{/if}}`,
		tags: ''
	},
	{
		name: 'IDFC First Credit Card (PDF)',
		password: '',
		account: 'Liabilities:CreditCard:IDFC',
		template: `{{#if (and (isDate ROW.A) (not (isBlank ROW.C)))}}
  {{date ROW.A}} {{ROW.B}}
  {{#if (regexpTest ROW.C "CR")}}
    Income:Refund:CreditCard:IDFC    -{{amount ROW.C}} INR
  {{else}}
    Expenses:Uncategorized           {{amount ROW.C}} INR
  {{/if}}
  Liabilities:CreditCard:IDFC
{{/if}}`,
		tags: ''
	},
	{
		name: 'Paytm Transactions',
		password: '',
		account: 'Assets:Bank:Paytm',
		template: `{{#if (isDate (regexpMatch ROW.A "(\\d{1,2}/\\d{1,2}/\\d{4}).*" group=1))}}
  {{date (regexpMatch ROW.A "(\\d{1,2}/\\d{1,2}/\\d{4}).*" group=1)}} {{ROW.B}}
  {{#if (isBlank ROW.G)}}
    Expenses:Uncategorized      {{amount ROW.F}} INR
    Assets:Bank:Paytm
  {{else}}
    Assets:Bank:Paytm            {{amount ROW.G}} INR
    Income:Uncategorized
  {{/if}}
{{/if}}`,
		tags: ''
	},
	{
		name: 'Annual Income Tax Statement 26AS',
		password: '',
		account: 'Income:Tax',
		template: `{{#if (isDate ROW.D)}}
  {{date ROW.D}} TDS deducted by {{findAbove "B" "LIMITED"}}
    Income:Uncategorized      {{ROW.J}} INR
    Expenses:Tax
{{/if}}`,
		tags: ''
	},
	{
		name: 'Consolidated Account Statement (CAS)',
		password: '',
		account: 'Assets:Investment:MutualFund',
		template: `{{#if (and (isDate ROW.A) (not (isBlank ROW.E)))}}
  {{date ROW.A}} {{ROW.B}}
    Assets:Investment:MutualFund      {{amount ROW.D}} INR
    Assets:Bank:Checking              {{negate (amount ROW.C)}} INR
{{/if}}`,
		tags: ''
	},
	{
		name: 'Kuvera Transactions (Mutual Funds)',
		password: '',
		account: 'Assets:Investment:MutualFund',
		template: `{{#if (isDate ROW.A)}}
  {{date ROW.A}} {{ROW.C}}
    {{#if (eq ROW.D "buy")}}
    Assets:Investment:MutualFund      {{ROW.E}} INR
    Assets:Bank:Checking              {{negate ROW.H}} INR
    {{/if}}
    {{#if (eq ROW.D "sell")}}
    Assets:Investment:MutualFund      -{{ROW.E}} INR
    Assets:Bank:Checking              {{ROW.H}} INR
    {{/if}}
{{/if}}`,
		tags: ''
	},
	{
		name: 'National Pension Scheme (NPS)',
		password: '',
		account: 'Assets:Investment:NPS',
		template: `{{#if (and (isDate ROW.A) (not (isBlank ROW.J)))}}
  {{date ROW.A}} {{ROW.B}}
    Assets:Investment:NPS_E      {{amount ROW.F}} INR
    Assets:Investment:NPS_C      {{amount ROW.I}} INR
    Assets:Investment:NPS_G      {{amount ROW.L}} INR
    {{#if (regexpTest ROW.B ".*Billing.*")}}
    Expenses:Charges:NPS
    {{else}}
    Assets:Bank:Checking
    {{/if}}
{{/if}}`,
		tags: ''
	},
	{
		name: 'Value Research (Mutual Fund)',
		password: '',
		account: 'Assets:Investment:MutualFund',
		template: `{{#if (isDate ROW.A)}}
  {{date ROW.A}} {{ROW.D}}
    Assets:Investment:MutualFund    {{ROW.E}} INR
    Assets:Bank:Checking            {{negate ROW.H}} INR
{{/if}}`,
		tags: ''
	},
	{
		name: 'Zerodha (Stock Trades)',
		password: '',
		account: 'Assets:Broker:Zerodha',
		template: `{{#if (isDate ROW.C)}}
  {{#if (eq ROW.G "buy")}}
  {{date ROW.C}} Purchased {{ROW.I}} Shares of {{ROW.A}}
        Assets:Stocks:{{ROW.A}}      {{ROW.I}} INR
        Assets:Broker:Zerodha
  {{/if}}
  {{#if (eq ROW.G "sell")}}
  {{date ROW.C}} Sold {{ROW.I}} Shares of {{ROW.A}}
        Assets:Stocks:{{ROW.A}}      -{{ROW.I}} INR
        Assets:Broker:Zerodha
  {{/if}}
{{/if}}`,
		tags: ''
	},
	{
		name: 'Mint (Intuit Export)',
		password: '',
		account: 'Assets:Bank:Unknown',
		template: `{{#if (isDate ROW.A)}}
  {{date ROW.A}} {{ROW.B}} | {{ROW.C}}
  {{#if (eq ROW.E "debit")}}
    Expenses:Uncategorized      {{amount ROW.D}} INR
    Assets:Bank:Unknown
  {{else}}
    Assets:Bank:Unknown          {{amount ROW.D}} INR
    Income:Uncategorized
  {{/if}}
{{/if}}`,
		tags: ''
	}
];

export function loadTemplates(): PdfTemplate[] {
	if (!existsSync(PDF_TEMPLATES_FILE)) {
		writeFileSync(PDF_TEMPLATES_FILE, JSON.stringify(BUILT_IN_TEMPLATES, null, 2));
		return [...BUILT_IN_TEMPLATES];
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

export function getBuiltInTemplates(): PdfTemplate[] {
	return [...BUILT_IN_TEMPLATES];
}
