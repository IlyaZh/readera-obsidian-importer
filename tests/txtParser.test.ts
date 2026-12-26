import { describe, expect, it } from "vitest";
import { parseTextExport } from "../src/parsers/txtParser";

describe("txtParser", () => {
	it("parses English ReadEra text export with title, author, notes, and pages", () => {
		const input = [
			"Database Internals",
			"Alex Petrov",
			"",
			"B-Trees are the most widely used data structure in databases.",
			"Note: Compare with LSM-Trees",
			"(p. 42)",
			"",
			"Write-ahead logging ensures durability across crashes. (p. 95)",
		].join("\n");

		const books = parseTextExport(input, "export.txt");
		expect(books).toHaveLength(1);

		const book = books[0]!;
		expect(book.title).toBe("Database Internals");
		expect(book.author).toBe("Alex Petrov");
		expect(book.quotes).toHaveLength(2);

		expect(book.quotes[0]).toEqual({
			text: "B-Trees are the most widely used data structure in databases.",
			note: "Compare with LSM-Trees",
			page: 42,
		});

		expect(book.quotes[1]).toEqual({
			text: "Write-ahead logging ensures durability across crashes.",
			page: 95,
		});
	});

	it("parses Russian ReadEra Markdown export with blockquotes and стр. markers", () => {
		const input = [
			"# Чистый код — Роберт Мартин",
			"",
			"---",
			"",
			"> Код читают гораздо чаще, чем пишут.",
			"> *Заметка: базовый принцип ревью*",
			"> *(стр. 18)*",
			"",
			"---",
			"",
			"> Функции должны быть маленькими.",
			"> *(стр. 54)*",
		].join("\n");

		const books = parseTextExport(input, "clean-code.md");
		expect(books).toHaveLength(1);
		expect(books[0]!.title).toBe("Чистый код");
		expect(books[0]!.author).toBe("Роберт Мартин");
		expect(books[0]!.quotes).toHaveLength(2);
		expect(books[0]!.quotes[0]!.note).toBe("базовый принцип ревью");
		expect(books[0]!.quotes[0]!.page).toBe(18);
		expect(books[0]!.quotes[1]!.page).toBe(54);
	});

	it("falls back to filename when no header block is present", () => {
		const input = "> Single standalone quote without a header block.\n> *(p. 7)*";
		const books = parseTextExport(input, "My Great Book.md");
		expect(books).toHaveLength(1);
		expect(books[0]!.title).toBe("My Great Book");
		expect(books[0]!.quotes[0]!.page).toBe(7);
	});

	it("returns an empty array for blank input", () => {
		expect(parseTextExport("   \n\n  ", "empty.txt")).toEqual([]);
	});
});
