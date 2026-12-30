import { describe, expect, it } from "vitest";
import {
	READERA_END_MARKER,
	READERA_START_MARKER,
	createBookNoteContent,
	formatQuoteBlock,
	mergeBookNoteContent,
	sanitizeFileName,
} from "../src/sync/markdownMerger";
import type { ReadEraBook, ReadEraPluginSettings } from "../src/types";

const DEFAULT_SETTINGS: ReadEraPluginSettings = {
	targetFolder: "03 Resources/Books",
	defaultTags: ["books"],
	includePageNumbers: true,
	includeTimestamp: false,
	highlightColorStyle: "off",
};

const BASE_BOOK: ReadEraBook = {
	title: "Database Internals",
	author: "Alex Petrov",
	quotes: [
		{
			id: "q-uuid-1",
			text: "B-Trees optimize read performance on disk.",
			note: "Initial thought",
			page: 42,
			color: "yellow",
			timestamp: Date.UTC(2026, 11, 20),
		},
	],
};

describe("markdownMerger", () => {
	it("sanitizes forbidden filesystem characters in file names", () => {
		expect(sanitizeFileName('Book: A/B \\ "Test" * ? < > | ...')).toBe("Book A B Test");
		expect(sanitizeFileName("   ")).toBe("Untitled Book");
	});

	it("creates a new book note matching the template", () => {
		const content = createBookNoteContent(BASE_BOOK, DEFAULT_SETTINGS, "2026-12-22");
		expect(content).toContain('title: "Database Internals"');
		expect(content).toContain('author: "Alex Petrov"');
		expect(content).toContain("source: readera");
		expect(content).toContain("updated: 2026-12-22");
		expect(content).toContain("  - books");
		expect(content).toContain("## My Notes");
		expect(content).toContain("## ReadEra Quotes");
		expect(content).toContain(READERA_START_MARKER);
		expect(content).toContain("> B-Trees optimize read performance on disk.");
		expect(content).toContain("> *Note: Initial thought*");
		expect(content).toContain("> *(p. 42)*");
		expect(content).toContain("<!-- rq:q-uuid-1 -->");
		expect(content).toContain(READERA_END_MARKER);
	});

	it("supports all highlight color styles and timestamp setting", () => {
		const quote = BASE_BOOK.quotes[0]!;

		const calloutSettings: ReadEraPluginSettings = {
			...DEFAULT_SETTINGS,
			highlightColorStyle: "callout",
			includeTimestamp: true,
		};
		const calloutBlock = formatQuoteBlock(quote, calloutSettings);
		expect(calloutBlock).toContain("> [!quote|yellow]");
		expect(calloutBlock).toContain("p. 42 · 2026-12-20");

		const markSettings: ReadEraPluginSettings = {
			...DEFAULT_SETTINGS,
			highlightColorStyle: "mark",
		};
		expect(formatQuoteBlock(quote, markSettings)).toContain(
			'> <mark class="readera-hl-yellow">B-Trees optimize read performance on disk.</mark>'
		);

		const tagSettings: ReadEraPluginSettings = {
			...DEFAULT_SETTINGS,
			highlightColorStyle: "tag",
		};
		expect(formatQuoteBlock(quote, tagSettings)).toContain("#readera/yellow");
	});

	it("is idempotent on repeated import and preserves user content and custom frontmatter", () => {
		const initial = createBookNoteContent(BASE_BOOK, DEFAULT_SETTINGS, "2026-12-20");
		const userEdited = initial
			.replace("  - books", "  - books\n  - systems\nrating: 5")
			.replace(
				"<!-- Your personal thoughts, summary, and links — the plugin never modifies this section -->",
				"My custom chapter summary and [[Related Note]]."
			) + "\n## Footer\nMy custom footer.\n";

		const result = mergeBookNoteContent(userEdited, BASE_BOOK, DEFAULT_SETTINGS, "2026-12-22");
		expect(result.changed).toBe(false);
		expect(result.addedQuotes).toBe(0);
		expect(result.updatedNotes).toBe(0);
		expect(result.content).toBe(userEdited);
	});

	it("appends only new quotes and updates changed notes by anchor without touching user edits", () => {
		const initial = createBookNoteContent(BASE_BOOK, DEFAULT_SETTINGS, "2026-12-20");
		// Simulate user editing the quote text slightly in Obsidian AND adding personal notes
		const userEdited = initial
			.replace("  - books", "  - books\n  - custom-tag")
			.replace("B-Trees optimize read performance on disk.", "B-Trees optimize *read* performance on disk.")
			.replace(
				"<!-- Your personal thoughts, summary, and links — the plugin never modifies this section -->",
				"Keep this summary intact!"
			);

		const updatedBook: ReadEraBook = {
			...BASE_BOOK,
			quotes: [
				{
					...BASE_BOOK.quotes[0]!,
					note: "Updated comment from ReadEra",
				},
				{
					id: "q-uuid-2",
					text: "LSM-Trees optimize write throughput.",
					page: 110,
				},
			],
		};

		const result = mergeBookNoteContent(userEdited, updatedBook, DEFAULT_SETTINGS, "2026-12-22");
		expect(result.changed).toBe(true);
		expect(result.addedQuotes).toBe(1);
		expect(result.updatedNotes).toBe(1);

		// Preserves user's custom frontmatter, personal notes, and edited quote text
		expect(result.content).toContain("  - custom-tag");
		expect(result.content).toContain("updated: 2026-12-22");
		expect(result.content).toContain("Keep this summary intact!");
		expect(result.content).toContain("B-Trees optimize *read* performance on disk.");
		// Updated note + appended new quote
		expect(result.content).toContain("> *Note: Updated comment from ReadEra*");
		expect(result.content).not.toContain("Initial thought");
		expect(result.content).toContain("> LSM-Trees optimize write throughput.");
		expect(result.content).toContain("<!-- rq:q-uuid-2 -->");
	});

	it("appends ReadEra section cleanly if existing file has no markers", () => {
		const existing = [
			"---",
			'title: "Database Internals"',
			"tags:",
			"  - my-reading-list",
			"---",
			"",
			"Existing manual notes here.",
		].join("\n");

		const result = mergeBookNoteContent(existing, BASE_BOOK, DEFAULT_SETTINGS, "2026-12-22");
		expect(result.changed).toBe(true);
		expect(result.addedQuotes).toBe(1);
		expect(result.content).toContain("Existing manual notes here.");
		expect(result.content).toContain("  - my-reading-list");
		expect(result.content).toContain("updated: 2026-12-22");
		expect(result.content).toContain(READERA_START_MARKER);
		expect(result.content).toContain(READERA_END_MARKER);
	});

	it("handles 1500 quotes efficiently in linear time", () => {
		const largeBook: ReadEraBook = {
			title: "Large Book",
			quotes: Array.from({ length: 1500 }, (_, i) => ({
				id: `id-${i}`,
				text: `Quote number ${i} with representative text content.`,
				note: i % 5 === 0 ? `Initial note ${i}` : undefined,
				page: i + 1,
			})),
		};

		const existing = createBookNoteContent(largeBook, DEFAULT_SETTINGS, "2026-12-20");

		const modifiedBook: ReadEraBook = {
			title: "Large Book",
			quotes: [
				...largeBook.quotes.map((q, i) =>
					i === 750 ? { ...q, note: "Edited mid-book note" } : q
				),
				{ id: "id-1500", text: "Brand new quote at the end.", page: 1501 },
			],
		};

		const start = Date.now();
		const result = mergeBookNoteContent(existing, modifiedBook, DEFAULT_SETTINGS, "2026-12-22");
		const elapsedMs = Date.now() - start;

		expect(result.addedQuotes).toBe(1);
		expect(result.updatedNotes).toBe(1);
		expect(elapsedMs).toBeLessThan(500);
	});
});
