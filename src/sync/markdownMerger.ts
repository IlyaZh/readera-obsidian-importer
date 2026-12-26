import type { ReadEraBook, ReadEraPluginSettings, ReadEraQuote } from "../types";

export const READERA_START_MARKER = "<!-- readera:start -->";
export const READERA_END_MARKER = "<!-- readera:end -->";

const ANCHOR_RE = /<!--\s*rq:([a-zA-Z0-9_-]+)\s*-->/;
const NOTE_LINE_RE = /^>\s*\*(?:Note|Заметка):\s*(.*?)\*\s*$/;
const META_LINE_RE = /^>\s*\*\([^)]*\)\*(?:\s+#readera\/[a-z]+)?\s*$/;
const CALLOUT_HEADER_RE = /^>\s*\[!quote(?:\|[a-z]+)?\]\s*$/i;
const MARK_TAG_RE = /<\/?mark(?:\s+[^>]*)?>/gi;

export interface MergeResult {
	content: string;
	changed: boolean;
	addedQuotes: number;
	updatedNotes: number;
}

export function sanitizeFileName(title: string): string {
	const cleaned = title
		.replace(/[\\/:*?"<>|]/g, " ")
		.replace(/\s+/g, " ")
		.trim()
		.replace(/\.+$/g, "")
		.trim();
	return cleaned.length > 0 ? cleaned : "Untitled Book";
}

export function formatIsoDate(date: Date = new Date()): string {
	const year = date.getFullYear();
	const month = String(date.getMonth() + 1).padStart(2, "0");
	const day = String(date.getDate()).padStart(2, "0");
	return `${year}-${month}-${day}`;
}

export function normalizeQuoteText(text: string): string {
	return text
		.replace(/\r\n?/g, "\n")
		.split("\n")
		.map((line) => line.replace(/^>\s?/, "").replace(MARK_TAG_RE, "").trim())
		.join(" ")
		.replace(/\s+/g, " ")
		.trim();
}

/**
 * Deterministic 32-bit FNV-1a hash (pure JS, no Node crypto dependency).
 */
export function fnv1aHex(input: string): string {
	let hash = 0x811c9dc5;
	for (let i = 0; i < input.length; i++) {
		hash ^= input.charCodeAt(i);
		hash = Math.imul(hash, 0x01000193);
	}
	return (hash >>> 0).toString(16).padStart(8, "0");
}

export function computeQuoteAnchor(quote: ReadEraQuote): string {
	if (quote.id) {
		const safeId = quote.id.replace(/[^a-zA-Z0-9_-]/g, "");
		if (safeId.length > 0) {
			return safeId;
		}
	}
	return fnv1aHex(normalizeQuoteText(quote.text));
}

function escapeYamlString(value: string): string {
	return value.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\r?\n/g, " ");
}

function sanitizeNoteText(note: string): string {
	return note.replace(/\r?\n/g, " ").replace(/\s+/g, " ").trim();
}

export function formatQuoteBlock(quote: ReadEraQuote, settings: ReadEraPluginSettings): string {
	const lines: string[] = [];
	const useColor = settings.highlightColorStyle !== "off" && Boolean(quote.color);

	if (useColor && settings.highlightColorStyle === "callout" && quote.color) {
		lines.push(`> [!quote|${quote.color}]`);
	}

	const rawTextLines = quote.text.replace(/\r\n?/g, "\n").split("\n");
	for (const line of rawTextLines) {
		const trimmed = line.trim();
		if (!trimmed) {
			lines.push(">");
		} else if (useColor && settings.highlightColorStyle === "mark" && quote.color) {
			lines.push(`> <mark class="readera-hl-${quote.color}">${trimmed}</mark>`);
		} else {
			lines.push(`> ${trimmed}`);
		}
	}

	if (quote.note && quote.note.trim().length > 0) {
		lines.push(`> *Note: ${sanitizeNoteText(quote.note)}*`);
	}

	const metaParts: string[] = [];
	if (settings.includePageNumbers && quote.page !== undefined && String(quote.page).trim().length > 0) {
		metaParts.push(`p. ${quote.page}`);
	}
	if (settings.includeTimestamp && quote.timestamp !== undefined) {
		metaParts.push(formatIsoDate(new Date(quote.timestamp)));
	}

	const inlineTag =
		useColor && settings.highlightColorStyle === "tag" && quote.color
			? `#readera/${quote.color}`
			: "";

	if (metaParts.length > 0 && inlineTag) {
		lines.push(`> *(${metaParts.join(" · ")})* ${inlineTag}`);
	} else if (metaParts.length > 0) {
		lines.push(`> *(${metaParts.join(" · ")})*`);
	} else if (inlineTag) {
		lines.push(`> ${inlineTag}`);
	}

	const anchor = computeQuoteAnchor(quote);
	lines.push(`<!-- rq:${anchor} -->`);

	return lines.join("\n");
}

function extractBlockAnchor(block: string): string | undefined {
	const match = block.match(ANCHOR_RE);
	return match?.[1];
}

function extractBlockNormalizedText(block: string): string {
	const quoteLines: string[] = [];
	for (const rawLine of block.replace(/\r\n?/g, "\n").split("\n")) {
		const line = rawLine.trim();
		if (!line) continue;
		if (ANCHOR_RE.test(line)) continue;
		if (CALLOUT_HEADER_RE.test(line)) continue;
		if (NOTE_LINE_RE.test(line)) continue;
		if (META_LINE_RE.test(line)) continue;
		if (/^>\s*#readera\/[a-z]+\s*$/i.test(line)) continue;
		quoteLines.push(line);
	}
	return normalizeQuoteText(quoteLines.join("\n"));
}

function extractBlockNote(block: string): string | undefined {
	for (const rawLine of block.replace(/\r\n?/g, "\n").split("\n")) {
		const match = rawLine.trim().match(NOTE_LINE_RE);
		if (match && match[1] !== undefined) {
			return sanitizeNoteText(match[1]);
		}
	}
	return undefined;
}

/**
 * Updates or inserts the `> *Note: ...*` line inside an existing quote block
 * without touching the quote text or other metadata.
 */
function updateNoteInBlock(block: string, newNote: string): string {
	const sanitized = sanitizeNoteText(newNote);
	const formattedNoteLine = `> *Note: ${sanitized}*`;
	const lines = block.replace(/\r\n?/g, "\n").split("\n");

	// Replace existing note line if present
	for (let i = 0; i < lines.length; i++) {
		const line = lines[i];
		if (line !== undefined && NOTE_LINE_RE.test(line.trim())) {
			lines[i] = formattedNoteLine;
			return lines.join("\n");
		}
	}

	// Otherwise insert before metadata / anchor lines at the bottom of the block
	let insertIdx = lines.length;
	for (let i = lines.length - 1; i >= 0; i--) {
		const trimmed = (lines[i] ?? "").trim();
		if (
			ANCHOR_RE.test(trimmed) ||
			META_LINE_RE.test(trimmed) ||
			/^>\s*#readera\/[a-z]+\s*$/i.test(trimmed)
		) {
			insertIdx = i;
		} else {
			break;
		}
	}

	lines.splice(insertIdx, 0, formattedNoteLine);
	return lines.join("\n");
}

function splitExistingQuoteBlocks(sectionBody: string): string[] {
	const trimmed = sectionBody.trim();
	if (!trimmed) {
		return [];
	}
	return trimmed
		.split(/\r?\n\s*---\s*(?:\r?\n|$)/)
		.map((b) => b.trim())
		.filter((b) => b.length > 0);
}

function joinQuoteBlocks(blocks: string[]): string {
	if (blocks.length === 0) {
		return "";
	}
	return `${blocks.join("\n\n---\n\n")}\n\n---`;
}

export function updateFrontmatterDate(content: string, dateStr: string): string {
	const normalized = content.replace(/\r\n?/g, "\n");
	const fmMatch = normalized.match(/^---\n([\s\S]*?)\n---(\n|$)/);
	if (!fmMatch) {
		return content;
	}

	const fmBody = fmMatch[1] ?? "";
	const trailing = fmMatch[2] ?? "";
	const rest = normalized.slice(fmMatch[0].length);

	let updatedFmBody: string;
	if (/^updated\s*:/m.test(fmBody)) {
		updatedFmBody = fmBody.replace(/^updated\s*:.*$/m, `updated: ${dateStr}`);
	} else {
		updatedFmBody = fmBody.length > 0 ? `${fmBody}\nupdated: ${dateStr}` : `updated: ${dateStr}`;
	}

	return `---\n${updatedFmBody}\n---${trailing}${rest}`;
}

export function createBookNoteContent(
	book: ReadEraBook,
	settings: ReadEraPluginSettings,
	dateStr: string = formatIsoDate()
): string {
	const fmLines: string[] = [
		"---",
		`title: "${escapeYamlString(book.title)}"`,
	];

	if (book.author && book.author.trim().length > 0) {
		fmLines.push(`author: "${escapeYamlString(book.author.trim())}"`);
	}

	fmLines.push("source: readera");
	fmLines.push(`updated: ${dateStr}`);

	if (settings.defaultTags.length > 0) {
		fmLines.push("tags:");
		for (const tag of settings.defaultTags) {
			fmLines.push(`  - ${tag}`);
		}
	}

	fmLines.push("---");

	// Deduplicate within initial book quotes
	const seenAnchors = new Set<string>();
	const seenTexts = new Set<string>();
	const blocks: string[] = [];

	for (const quote of book.quotes) {
		const normText = normalizeQuoteText(quote.text);
		if (!normText) continue;
		const anchor = computeQuoteAnchor(quote);
		if (seenAnchors.has(anchor) || seenTexts.has(normText)) continue;
		seenAnchors.add(anchor);
		seenTexts.add(normText);
		blocks.push(formatQuoteBlock(quote, settings));
	}

	const quotesBody = joinQuoteBlocks(blocks);

	return [
		fmLines.join("\n"),
		"",
		"## My Notes",
		"<!-- Your personal thoughts, summary, and links — the plugin never modifies this section -->",
		"",
		"## ReadEra Quotes",
		READERA_START_MARKER,
		quotesBody,
		READERA_END_MARKER,
		"",
	].join("\n");
}

export function mergeBookNoteContent(
	existingContent: string,
	book: ReadEraBook,
	settings: ReadEraPluginSettings,
	dateStr: string = formatIsoDate()
): MergeResult {
	const normalized = existingContent.replace(/\r\n?/g, "\n");
	const startIdx = normalized.indexOf(READERA_START_MARKER);
	const endIdx = normalized.indexOf(READERA_END_MARKER);

	// Case 1: Existing file does not yet contain markers — append ReadEra section at the bottom
	if (startIdx === -1 || endIdx === -1 || endIdx < startIdx) {
		const seenAnchors = new Set<string>();
		const seenTexts = new Set<string>();
		const blocks: string[] = [];

		for (const quote of book.quotes) {
			const normText = normalizeQuoteText(quote.text);
			if (!normText) continue;
			const anchor = computeQuoteAnchor(quote);
			if (seenAnchors.has(anchor) || seenTexts.has(normText)) continue;
			seenAnchors.add(anchor);
			seenTexts.add(normText);
			blocks.push(formatQuoteBlock(quote, settings));
		}

		if (blocks.length === 0) {
			return { content: existingContent, changed: false, addedQuotes: 0, updatedNotes: 0 };
		}

		const updatedHeader = updateFrontmatterDate(normalized, dateStr).trimEnd();
		const appendedSection = [
			"## ReadEra Quotes",
			READERA_START_MARKER,
			joinQuoteBlocks(blocks),
			READERA_END_MARKER,
		].join("\n");

		return {
			content: `${updatedHeader}\n\n${appendedSection}\n`,
			changed: true,
			addedQuotes: blocks.length,
			updatedNotes: 0,
		};
	}

	// Case 2: Existing file has markers — O(N + M) Map-indexed merge
	const beforeMarker = normalized.slice(0, startIdx + READERA_START_MARKER.length);
	const insideMarkers = normalized.slice(startIdx + READERA_START_MARKER.length, endIdx);
	const afterMarker = normalized.slice(endIdx);

	const blocks = splitExistingQuoteBlocks(insideMarkers);
	const anchorIndex = new Map<string, number>();
	const textIndex = new Map<string, number>();

	for (let i = 0; i < blocks.length; i++) {
		const block = blocks[i];
		if (!block) continue;
		const anchor = extractBlockAnchor(block);
		if (anchor && !anchorIndex.has(anchor)) {
			anchorIndex.set(anchor, i);
		}
		const normText = extractBlockNormalizedText(block);
		if (normText && !textIndex.has(normText)) {
			textIndex.set(normText, i);
		}
	}

	let addedQuotes = 0;
	let updatedNotes = 0;
	const seenInBatch = new Set<string>();

	for (const quote of book.quotes) {
		const normText = normalizeQuoteText(quote.text);
		if (!normText) continue;

		const anchor = computeQuoteAnchor(quote);
		const batchKey = `${anchor}::${normText}`;
		if (seenInBatch.has(batchKey)) continue;
		seenInBatch.add(batchKey);

		const existingIdx = anchorIndex.get(anchor) ?? textIndex.get(normText);

		if (existingIdx === undefined) {
			const newBlock = formatQuoteBlock(quote, settings);
			const newIdx = blocks.length;
			blocks.push(newBlock);
			anchorIndex.set(anchor, newIdx);
			textIndex.set(normText, newIdx);
			addedQuotes++;
		} else if (quote.note && quote.note.trim().length > 0) {
			const currentBlock = blocks[existingIdx];
			if (currentBlock !== undefined) {
				const incomingNote = sanitizeNoteText(quote.note);
				const currentNote = extractBlockNote(currentBlock);
				if (incomingNote !== currentNote) {
					blocks[existingIdx] = updateNoteInBlock(currentBlock, incomingNote);
					updatedNotes++;
				}
			}
		}
	}

	if (addedQuotes === 0 && updatedNotes === 0) {
		return {
			content: existingContent,
			changed: false,
			addedQuotes: 0,
			updatedNotes: 0,
		};
	}

	const newInside = `\n${joinQuoteBlocks(blocks)}\n`;
	const merged = `${beforeMarker}${newInside}${afterMarker}`;
	const withUpdatedDate = updateFrontmatterDate(merged, dateStr);

	return {
		content: withUpdatedDate,
		changed: withUpdatedDate !== normalized,
		addedQuotes,
		updatedNotes,
	};
}
