/**
 * Parser HTML — bloco 05.3 (extração de metadados)
 *
 * htmlparser2 → modelo PEQUENO e determinístico usado pelos extratores:
 * title, metas (name/property), canonical, blocos JSON-LD e microdata
 * (itemscope/itemprop). Nenhuma decisão de negócio vive aqui — apenas
 * parsing. Conteúdo já vem truncado a montante (limite de 3 MiB).
 */

import { Parser } from 'htmlparser2';

export interface MetaEntry {
	attr: 'name' | 'property' | 'http-equiv';
	key: string;
	content: string;
}

export interface MicrodataProp {
	prop: string;
	value: string;
}

export interface MicrodataItem {
	itemType: string | null;
	props: MicrodataProp[];
}

export interface ParsedDocument {
	title: string | null;
	metas: MetaEntry[];
	canonicalUrl: string | null;
	jsonLdBlocks: string[];
	microdata: MicrodataItem[];
}

const VOID_TAGS = new Set(['meta', 'link', 'img', 'br', 'input', 'hr', 'source', 'area', 'base', 'col', 'embed', 'track', 'wbr']);

interface PropEntry {
	prop: string;
	value: string;
	pendingText: boolean;
}

interface ScopeEntry {
	itemType: string | null;
	props: PropEntry[];
}

export function parseHtml(html: string): ParsedDocument {
	const doc: ParsedDocument = { title: null, metas: [], canonicalUrl: null, jsonLdBlocks: [], microdata: [] };
	let titleText = '';
	let scriptText = '';
	let inLdScript = false;
	let inTitle = false;

	const scopes: ScopeEntry[] = [];
	const scopeStack: ScopeEntry[] = [];
	const elementStack: Array<{ tag: string; scope: ScopeEntry | null; prop: PropEntry | null }> = [];

	const currentScope = (): ScopeEntry | null => scopes[scopes.length - 1] ?? null;

	const parser = new Parser({
		onopentag(name, attribs) {
			const element: { tag: string; scope: ScopeEntry | null; prop: PropEntry | null } = { tag: name, scope: null, prop: null };
			if (!VOID_TAGS.has(name)) elementStack.push(element);

			if (name === 'title') inTitle = true;
			if (name === 'meta') {
				const attr = attribs.name ? 'name' : attribs.property ? 'property' : attribs['http-equiv'] ? 'http-equiv' : null;
				const key = attribs.name ?? attribs.property ?? attribs['http-equiv'] ?? '';
				if (attr && key !== '' && attribs.content) doc.metas.push({ attr, key: key.toLowerCase(), content: attribs.content });
			}
			if (name === 'link' && (attribs.rel ?? '').toLowerCase() === 'canonical' && attribs.href) {
				doc.canonicalUrl = attribs.href;
			}
			if (name === 'script') {
				const type = (attribs.type ?? '').toLowerCase();
				if (type === 'application/ld+json' || type === 'ld+json') {
					inLdScript = true;
					scriptText = '';
				}
			}
			if (attribs.itemscope !== undefined) {
				const scope: ScopeEntry = { itemType: attribs.itemtype ?? null, props: [] };
				scopes.push(scope);
				element.scope = scope;
				scopeStack.push(scope);
			} else if (attribs.itemprop !== undefined && currentScope()) {
				const fromAttr = attribs.content ?? attribs.href ?? attribs.src ?? '';
				const entry: PropEntry = { prop: attribs.itemprop.toLowerCase(), value: fromAttr, pendingText: fromAttr === '' };
				currentScope()!.props.push(entry);
				element.prop = entry;
			}
		},
		ontext(text) {
			if (inTitle) titleText += text;
			if (inLdScript) scriptText += text;
			for (const scope of scopes) {
				for (const entry of scope.props) {
					if (entry.pendingText) entry.value += text;
				}
			}
		},
		onclosetag(name) {
			if (VOID_TAGS.has(name)) return;
			if (name === 'title') inTitle = false;
			if (name === 'script' && inLdScript) {
				inLdScript = false;
				if (scriptText.trim() !== '') doc.jsonLdBlocks.push(scriptText);
			}
			const element = [...elementStack].reverse().find((e) => e.tag === name);
			if (!element) return;
			const idx = elementStack.lastIndexOf(element);
			if (idx >= 0) elementStack.splice(idx, 1);

			if (element.prop && element.prop.pendingText) {
				element.prop.value = element.prop.value.trim();
				element.prop.pendingText = false;
			}
			if (element.scope) {
				const scopeIdx = scopes.indexOf(element.scope);
				if (scopeIdx >= 0) {
					scopes.splice(scopeIdx, 1);
					doc.microdata.push({ itemType: element.scope.itemType, props: element.scope.props.map((p) => ({ prop: p.prop, value: p.value })) });
				}
				const stIdx = scopeStack.lastIndexOf(element.scope);
				if (stIdx >= 0) scopeStack.splice(stIdx, 1);
			}
		},
	});

	parser.write(html);
	parser.end();
	doc.title = titleText.trim() !== '' ? titleText.trim() : null;
	return doc;
}
