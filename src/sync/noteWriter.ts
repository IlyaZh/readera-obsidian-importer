import { App, TFile, normalizePath } from "obsidian";
import type { ImportSummary, ReadEraBook, ReadEraPluginSettings } from "../types";
import {
	createBookNoteContent,
	formatIsoDate,
	mergeBookNoteContent,
	sanitizeFileName,
} from "./markdownMerger";

async function ensureFolderExists(app: App, folderPath: string): Promise<void> {
	const normalized = normalizePath(folderPath.trim());
	if (!normalized || normalized === "/") {
		return;
	}

	const parts = normalized.split("/").filter((p) => p.length > 0);
	let current = "";

	for (const part of parts) {
		current = current ? `${current}/${part}` : part;
		const existing = app.vault.getAbstractFileByPath(current);
		if (!existing) {
			await app.vault.createFolder(current);
		}
	}
}

export async function importBooksToVault(
	app: App,
	books: ReadEraBook[],
	settings: ReadEraPluginSettings
): Promise<ImportSummary> {
	const summary: ImportSummary = {
		created: 0,
		updated: 0,
		skipped: 0,
		newQuotes: 0,
		updatedNotes: 0,
		errors: [],
	};

	const targetFolder = normalizePath(settings.targetFolder.trim() || "03 Resources/Books");
	await ensureFolderExists(app, targetFolder);

	const today = formatIsoDate(new Date());

	for (const book of books) {
		try {
			const safeName = sanitizeFileName(book.title);
			const filePath = normalizePath(`${targetFolder}/${safeName}.md`);
			const existing = app.vault.getAbstractFileByPath(filePath);

			if (!existing) {
				const content = createBookNoteContent(book, settings, today);
				await app.vault.create(filePath, content);
				summary.created++;
				summary.newQuotes += book.quotes.length;
			} else if (existing instanceof TFile) {
				const currentContent = await app.vault.read(existing);
				const merged = mergeBookNoteContent(currentContent, book, settings, today);

				if (merged.changed) {
					await app.vault.modify(existing, merged.content);
					summary.updated++;
					summary.newQuotes += merged.addedQuotes;
					summary.updatedNotes += merged.updatedNotes;
				} else {
					summary.skipped++;
				}
			} else {
				summary.errors.push(`Cannot write "${filePath}": a folder with that name exists.`);
			}
		} catch (error) {
			const msg = error instanceof Error ? error.message : String(error);
			summary.errors.push(`Failed to import "${book.title}": ${msg}`);
		}
	}

	return summary;
}
