import { strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { parseImportFile } from "../src/parsers";
import { parseBackupArchive } from "../src/parsers/backupParser";

function createZipBuffer(entries: Record<string, unknown>): Uint8Array {
	const files: Record<string, Uint8Array> = {};
	for (const [name, content] of Object.entries(entries)) {
		const raw = typeof content === "string" ? content : JSON.stringify(content);
		files[name] = strToU8(raw);
	}
	return zipSync(files);
}

describe("backupParser", () => {
	it("parses ReadEra Premium docs_*.json multi-chunk backups", () => {
		const archive = createZipBuffer({
			"meta.json": { appname: "ReadEra Premium - 26.12.04+2380" },
			"docs_1.json": [
				{
					uri: "doc-1",
					data: {
						doc_title: "Database Internals",
						doc_authors: "Alex Petrov",
						doc_file_name_title: "Database_Internals",
					},
					citations: [
						{
							note_uri: "uuid-second",
							note_body: "Second quote in book",
							note_extra: "Important insight",
							note_page: 84,
							note_index: 0.42,
							note_mark: 2,
							note_insert_time: 1766728856659,
						},
						{
							note_uri: "uuid-first",
							note_body: "First quote in book",
							note_page: 22,
							note_index: 0.09,
							note_mark: 0,
							note_insert_time: 1766728850000,
						},
					],
				},
				{
					uri: "doc-empty",
					data: {
						doc_title: "Unread Book",
					},
					citations: [],
				},
			],
			"docs_2.json": [
				{
					uri: "doc-pdf",
					data: {
						doc_file_name_title: "The_Clean_Coder",
						doc_format: "PDF",
					},
					citations: [
						{
							note_uri: "uuid-pdf-1",
							note_body: "Professionals take responsibility.",
							note_page: 12,
							note_index: 0.05,
							note_mark: 1,
						},
					],
				},
			],
		});

		const books = parseBackupArchive(archive);
		expect(books).toHaveLength(2);

		const dbBook = books[0]!;
		expect(dbBook.title).toBe("Database Internals");
		expect(dbBook.author).toBe("Alex Petrov");
		expect(dbBook.quotes).toHaveLength(2);
		// Sorted by note_index ascending
		expect(dbBook.quotes[0]!.id).toBe("uuid-first");
		expect(dbBook.quotes[0]!.color).toBeUndefined();
		expect(dbBook.quotes[1]!.id).toBe("uuid-second");
		expect(dbBook.quotes[1]!.note).toBe("Important insight");
		expect(dbBook.quotes[1]!.color).toBe("green");

		const pdfBook = books[1]!;
		expect(pdfBook.title).toBe("The Clean Coder");
		expect(pdfBook.author).toBeUndefined();
		expect(pdfBook.quotes[0]!.color).toBe("yellow");
	});

	it("parses legacy library.json backup format", () => {
		const archive = createZipBuffer({
			"library.json": {
				docs: [
					{
						data: {
							doc_title: "Designing Data-Intensive Applications",
							doc_authors: "Martin Kleppmann",
						},
						citations: [
							{
								note_body: "Reliability means continuing to work correctly.",
								note_page: 6,
								note_mark: 3,
							},
						],
					},
				],
			},
		});

		const books = parseImportFile("backup.bak", archive.slice().buffer);
		expect(books).toHaveLength(1);
		expect(books[0]!.title).toBe("Designing Data-Intensive Applications");
		expect(books[0]!.quotes[0]!.color).toBe("blue");
	});

	it("throws a descriptive error on invalid archives", () => {
		const notAZip = strToU8("this is not a zip file");
		expect(() => parseBackupArchive(notAZip)).toThrow(/Failed to unzip/i);

		const emptyZip = createZipBuffer({ "meta.json": { version: 1 } });
		expect(() => parseBackupArchive(emptyZip)).toThrow(/docs_\*\.json or library\.json/i);
	});
});
