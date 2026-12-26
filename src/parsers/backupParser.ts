import { strFromU8, unzipSync } from "fflate";
import type { HighlightColor, ReadEraBook, ReadEraQuote } from "../types";

interface RawReadEraDocData {
	doc_title?: string | null;
	doc_authors?: string | null;
	doc_file_name_title?: string | null;
}

interface RawReadEraCitation {
	note_uri?: string | null;
	note_body?: string | null;
	note_extra?: string | null;
	note_page?: number | string | null;
	note_index?: number | null;
	note_mark?: number | string | null;
	note_insert_time?: number | null;
	note_modified_time?: number | null;
}

interface RawReadEraDoc {
	uri?: string;
	data?: RawReadEraDocData | null;
	citations?: RawReadEraCitation[] | null;
}

const MARK_COLOR_MAP: Record<number, HighlightColor> = {
	1: "yellow",
	2: "green",
	3: "blue",
	4: "red",
	5: "purple",
	6: "orange",
	7: "gray",
};

const VALID_COLORS = new Set<HighlightColor>([
	"yellow",
	"green",
	"blue",
	"red",
	"purple",
	"orange",
	"gray",
]);

function mapMarkToColor(mark: number | string | null | undefined): HighlightColor | undefined {
	if (mark === null || mark === undefined || mark === 0 || mark === "0") {
		return undefined;
	}
	if (typeof mark === "number") {
		return MARK_COLOR_MAP[mark];
	}
	const normalized = mark.trim().toLowerCase();
	const numeric = Number(normalized);
	if (!Number.isNaN(numeric) && numeric > 0) {
		return MARK_COLOR_MAP[numeric];
	}
	if (VALID_COLORS.has(normalized as HighlightColor)) {
		return normalized as HighlightColor;
	}
	return undefined;
}

function cleanFileNameTitle(raw: string): string {
	const trimmed = raw.trim();
	if (!trimmed.includes(" ") && trimmed.includes("_")) {
		return trimmed.replace(/_+/g, " ").replace(/\s+/g, " ").trim();
	}
	return trimmed;
}

function extractRawDocs(files: Record<string, Uint8Array>): RawReadEraDoc[] {
	const entries = Object.keys(files);

	// Current ReadEra / ReadEra Premium format: docs_1.json, docs_2.json, ...
	const docsChunkEntries = entries
		.filter((name) => /(^|\/)docs_\d+\.json$/i.test(name))
		.sort((a, b) => {
			const numA = Number(a.match(/docs_(\d+)\.json$/i)?.[1] ?? 0);
			const numB = Number(b.match(/docs_(\d+)\.json$/i)?.[1] ?? 0);
			return numA - numB;
		});

	if (docsChunkEntries.length > 0) {
		const allDocs: RawReadEraDoc[] = [];
		for (const entry of docsChunkEntries) {
			const bytes = files[entry];
			if (!bytes) continue;
			const parsed: unknown = JSON.parse(strFromU8(bytes));
			if (Array.isArray(parsed)) {
				allDocs.push(...(parsed as RawReadEraDoc[]));
			} else if (
				parsed &&
				typeof parsed === "object" &&
				Array.isArray((parsed as { docs?: unknown }).docs)
			) {
				allDocs.push(...((parsed as { docs: RawReadEraDoc[] }).docs));
			}
		}
		return allDocs;
	}

	// Legacy ReadEra backup format: library.json containing { docs: [...] }
	const libraryEntry = entries.find((name) => /(^|\/)library\.json$/i.test(name));
	if (libraryEntry) {
		const bytes = files[libraryEntry];
		if (bytes) {
			const parsed: unknown = JSON.parse(strFromU8(bytes));
			if (Array.isArray(parsed)) {
				return parsed as RawReadEraDoc[];
			}
			if (
				parsed &&
				typeof parsed === "object" &&
				Array.isArray((parsed as { docs?: unknown }).docs)
			) {
				return (parsed as { docs: RawReadEraDoc[] }).docs;
			}
		}
	}

	throw new Error("Invalid ReadEra backup: could not find docs_*.json or library.json inside archive.");
}

function parseCitation(raw: RawReadEraCitation): ReadEraQuote | null {
	const text = typeof raw.note_body === "string" ? raw.note_body.trim() : "";
	if (!text) {
		return null;
	}

	const quote: ReadEraQuote = { text };

	if (typeof raw.note_uri === "string" && raw.note_uri.trim().length > 0) {
		quote.id = raw.note_uri.trim();
	}

	if (typeof raw.note_extra === "string" && raw.note_extra.trim().length > 0) {
		quote.note = raw.note_extra.trim();
	}

	if (typeof raw.note_page === "number" && Number.isFinite(raw.note_page) && raw.note_page > 0) {
		quote.page = raw.note_page;
	} else if (typeof raw.note_page === "string" && raw.note_page.trim().length > 0) {
		quote.page = raw.note_page.trim();
	}

	if (typeof raw.note_index === "number" && Number.isFinite(raw.note_index)) {
		quote.position = raw.note_index;
	}

	const color = mapMarkToColor(raw.note_mark);
	if (color) {
		quote.color = color;
	}

	const ts = raw.note_insert_time ?? raw.note_modified_time;
	if (typeof ts === "number" && Number.isFinite(ts) && ts > 0) {
		quote.timestamp = ts;
	}

	return quote;
}

function sortQuotesInReadingOrder(quotes: ReadEraQuote[]): ReadEraQuote[] {
	return [...quotes].sort((a, b) => {
		if (a.position !== undefined && b.position !== undefined && a.position !== b.position) {
			return a.position - b.position;
		}
		const pageA = typeof a.page === "number" ? a.page : Number.NaN;
		const pageB = typeof b.page === "number" ? b.page : Number.NaN;
		if (!Number.isNaN(pageA) && !Number.isNaN(pageB) && pageA !== pageB) {
			return pageA - pageB;
		}
		if (a.timestamp !== undefined && b.timestamp !== undefined && a.timestamp !== b.timestamp) {
			return a.timestamp - b.timestamp;
		}
		return 0;
	});
}

export function parseBackupArchive(data: Uint8Array): ReadEraBook[] {
	let files: Record<string, Uint8Array>;
	try {
		files = unzipSync(data);
	} catch (error) {
		const message = error instanceof Error ? error.message : String(error);
		throw new Error(`Failed to unzip ReadEra backup archive: ${message}`);
	}

	const rawDocs = extractRawDocs(files);
	const books: ReadEraBook[] = [];

	for (const doc of rawDocs) {
		if (!doc || !Array.isArray(doc.citations) || doc.citations.length === 0) {
			continue;
		}

		const quotes = sortQuotesInReadingOrder(
			doc.citations
				.map(parseCitation)
				.filter((q): q is ReadEraQuote => q !== null)
		);

		if (quotes.length === 0) {
			continue;
		}

		const docTitle = doc.data?.doc_title?.trim();
		const fileNameTitle = doc.data?.doc_file_name_title?.trim();
		const title = docTitle || (fileNameTitle ? cleanFileNameTitle(fileNameTitle) : "Untitled Book");

		const author = doc.data?.doc_authors?.trim() || undefined;

		books.push({
			title,
			author,
			quotes,
		});
	}

	return books;
}
