import type { ReadEraBook, ReadEraQuote } from "../types";

const NOTE_PREFIX_RE = /^(?:>\s*)?(?:\*{1,2})?(?:note|comment|заметка|комментарий)\s*:\s*(.+?)(?:\*{1,2})?$/i;
const PAGE_ONLY_LINE_RE = /^(?:>\s*)?(?:\*{1,2})?[(\[]?\s*(?:p\.|pp\.|page|стр\.|с\.)\s*([0-9]+(?:[-–][0-9]+)?)\s*[)\]]?(?:\*{1,2})?$/i;
const INLINE_PAGE_SUFFIX_RE = /\s*[(\[]\s*(?:p\.|pp\.|page|стр\.|с\.)\s*([0-9]+(?:[-–][0-9]+)?)\s*[)\]]\s*$/i;
const AUTHOR_PREFIX_RE = /^(?:author|автор)\s*:\s*(.+)$/i;
const READERA_FOOTER_RE = /^(?:exported\s+from\s+readera|shared\s+via\s+readera|readera)\b/i;

function stripQuotePrefix(line: string): string {
	return line.replace(/^>\s?/, "").trim();
}

function cleanFileNameFallback(fileName: string): string {
	const withoutExt = fileName.replace(/\.(txt|md)$/i, "").trim();
	return withoutExt || "Untitled Book";
}

function parsePageValue(raw: string): number | string {
	const num = Number(raw);
	return Number.isInteger(num) && String(num) === raw ? num : raw;
}

function parseQuoteBlock(block: string): ReadEraQuote | null {
	const rawLines = block
		.split("\n")
		.map((line) => line.trim())
		.filter((line) => line.length > 0 && !/^[-*_]{3,}$/.test(line));

	if (rawLines.length === 0) {
		return null;
	}

	if (rawLines.length === 1 && READERA_FOOTER_RE.test(rawLines[0] ?? "")) {
		return null;
	}

	const textLines: string[] = [];
	const noteLines: string[] = [];
	let page: number | string | undefined;

	for (const line of rawLines) {
		if (READERA_FOOTER_RE.test(line)) {
			continue;
		}

		const pageMatch = line.match(PAGE_ONLY_LINE_RE);
		if (pageMatch && pageMatch[1]) {
			page = parsePageValue(pageMatch[1]);
			continue;
		}

		const noteMatch = line.match(NOTE_PREFIX_RE);
		if (noteMatch && noteMatch[1]) {
			noteLines.push(noteMatch[1].trim());
			continue;
		}

		const cleaned = stripQuotePrefix(line);
		if (cleaned.length > 0) {
			textLines.push(cleaned);
		}
	}

	if (textLines.length === 0) {
		return null;
	}

	let text = textLines.join("\n").trim();

	// Extract inline page marker at the end of the quote text if no dedicated page line was found
	if (page === undefined) {
		const inlinePageMatch = text.match(INLINE_PAGE_SUFFIX_RE);
		if (inlinePageMatch && inlinePageMatch[1]) {
			page = parsePageValue(inlinePageMatch[1]);
			text = text.replace(INLINE_PAGE_SUFFIX_RE, "").trim();
		}
	}

	if (!text) {
		return null;
	}

	const quote: ReadEraQuote = { text };
	if (noteLines.length > 0) {
		quote.note = noteLines.join(" ").trim();
	}
	if (page !== undefined) {
		quote.page = page;
	}

	return quote;
}

function isLikelyHeaderBlock(block: string): boolean {
	const lines = block
		.split("\n")
		.map((l) => l.trim())
		.filter((l) => l.length > 0);
	if (lines.length === 0 || lines.length > 3) {
		return false;
	}
	// Markdown heading or short 1-2 line title/author block without blockquote/page/note markers
	const first = lines[0] ?? "";
	if (first.startsWith("#")) {
		return true;
	}
	if (lines.some((l) => l.startsWith(">") || NOTE_PREFIX_RE.test(l) || PAGE_ONLY_LINE_RE.test(l))) {
		return false;
	}
	return lines.every((l) => l.length <= 120);
}

export function parseTextExport(content: string, fileName = "Untitled Book.txt"): ReadEraBook[] {
	const normalized = content.replace(/\r\n?/g, "\n").trim();
	if (!normalized) {
		return [];
	}

	// Split into blocks by blank lines or horizontal rule separators
	const rawBlocks = normalized
		.split(/\n(?:\s*\n|\s*[-*_]{3,}\s*\n)+/)
		.map((b) => b.trim())
		.filter((b) => b.length > 0);

	if (rawBlocks.length === 0) {
		return [];
	}

	let title = cleanFileNameFallback(fileName);
	let author: string | undefined;
	let startIndex = 0;

	// If there are multiple blocks and the first looks like a title/author header, extract metadata
	const firstBlock = rawBlocks[0];
	if (rawBlocks.length > 1 && firstBlock && isLikelyHeaderBlock(firstBlock)) {
		const headerLines = firstBlock
			.split("\n")
			.map((l) => l.replace(/^#+\s*/, "").trim())
			.filter((l) => l.length > 0);

		if (headerLines[0]) {
			const dashSplit = headerLines[0].split(/\s+[—–-]\s+/);
			if (headerLines.length === 1 && dashSplit.length === 2 && dashSplit[0] && dashSplit[1]) {
				title = dashSplit[0].trim();
				author = dashSplit[1].trim();
			} else {
				title = headerLines[0];
				if (headerLines[1]) {
					const authorMatch = headerLines[1].match(AUTHOR_PREFIX_RE);
					author = (authorMatch?.[1] ?? headerLines[1]).trim();
				}
			}
			startIndex = 1;
		}
	}

	const quotes: ReadEraQuote[] = [];
	for (let i = startIndex; i < rawBlocks.length; i++) {
		const block = rawBlocks[i];
		if (!block) continue;
		const quote = parseQuoteBlock(block);
		if (quote) {
			quotes.push(quote);
		}
	}

	if (quotes.length === 0) {
		return [];
	}

	return [
		{
			title,
			author,
			quotes,
		},
	];
}
