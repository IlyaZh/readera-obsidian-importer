import { App, Modal, Notice } from "obsidian";
import { parseImportFile } from "./parsers";
import { importBooksToVault } from "./sync/noteWriter";
import type { ReadEraBook, ReadEraPluginSettings } from "./types";

export class ReadEraImportModal extends Modal {
	private settings: ReadEraPluginSettings;
	private books: ReadEraBook[] = [];
	private selectedIndices = new Set<number>();
	private isImporting = false;

	private statusEl!: HTMLDivElement;
	private listContainerEl!: HTMLDivElement;
	private importBtnEl!: HTMLButtonElement;

	constructor(app: App, settings: ReadEraPluginSettings) {
		super(app);
		this.settings = settings;
	}

	onOpen(): void {
		const { contentEl } = this;
		contentEl.empty();
		contentEl.addClass("readera-import-modal");

		contentEl.createEl("h2", { text: "Import from ReadEra" });
		contentEl.createEl("p", {
			cls: "readera-import-desc",
			text: "Select a ReadEra backup (.bak, .zip) or a single-book quote export (.txt, .md).",
		});

		const fileRow = contentEl.createDiv({ cls: "readera-file-row" });
		const fileInput = fileRow.createEl("input", {
			type: "file",
			cls: "readera-file-input",
			attr: {
				accept: ".bak,.zip,.txt,.md",
			},
		});

		fileInput.addEventListener("change", () => {
			const file = fileInput.files?.[0];
			if (file) {
				void this.handleFileSelected(file);
			}
		});

		this.statusEl = contentEl.createDiv({ cls: "readera-status" });
		this.listContainerEl = contentEl.createDiv({ cls: "readera-book-list-container" });

		const footerEl = contentEl.createDiv({ cls: "readera-modal-footer" });
		const cancelBtn = footerEl.createEl("button", { text: "Cancel" });
		cancelBtn.addEventListener("click", () => this.close());

		this.importBtnEl = footerEl.createEl("button", {
			text: "Import",
			cls: "mod-cta",
		});
		this.importBtnEl.disabled = true;
		this.importBtnEl.addEventListener("click", () => {
			void this.handleImport();
		});
	}

	onClose(): void {
		this.contentEl.empty();
	}

	private async handleFileSelected(file: File): Promise<void> {
		this.books = [];
		this.selectedIndices.clear();
		this.listContainerEl.empty();
		this.updateImportButtonState();
		this.setStatus(`Reading "${file.name}"...`, false);

		try {
			const buffer = await file.arrayBuffer();
			const parsedBooks = parseImportFile(file.name, buffer);

			if (parsedBooks.length === 0) {
				this.setStatus("No books with quotes were found in this file.", true);
				return;
			}

			this.books = parsedBooks;
			for (let i = 0; i < parsedBooks.length; i++) {
				this.selectedIndices.add(i);
			}

			const totalQuotes = parsedBooks.reduce((sum, b) => sum + b.quotes.length, 0);
			this.setStatus(
				`Found ${parsedBooks.length} book${parsedBooks.length === 1 ? "" : "s"} (${totalQuotes} quote${totalQuotes === 1 ? "" : "s"}).`,
				false
			);

			this.renderBookList();
			this.updateImportButtonState();
		} catch (error) {
			const message = error instanceof Error ? error.message : String(error);
			this.setStatus(`Could not parse file: ${message}`, true);
		}
	}

	private renderBookList(): void {
		this.listContainerEl.empty();

		if (this.books.length > 1) {
			const controlsEl = this.listContainerEl.createDiv({ cls: "readera-selection-controls" });
			const selectAllBtn = controlsEl.createEl("button", {
				text: "Select all",
				cls: "readera-link-btn",
			});
			selectAllBtn.addEventListener("click", () => {
				for (let i = 0; i < this.books.length; i++) {
					this.selectedIndices.add(i);
				}
				this.renderBookList();
				this.updateImportButtonState();
			});

			const deselectAllBtn = controlsEl.createEl("button", {
				text: "Deselect all",
				cls: "readera-link-btn",
			});
			deselectAllBtn.addEventListener("click", () => {
				this.selectedIndices.clear();
				this.renderBookList();
				this.updateImportButtonState();
			});
		}

		const listEl = this.listContainerEl.createDiv({ cls: "readera-book-list" });

		this.books.forEach((book, index) => {
			const itemLabel = listEl.createEl("label", { cls: "readera-book-item" });
			const checkbox = itemLabel.createEl("input", {
				type: "checkbox",
				cls: "readera-book-checkbox",
			});
			checkbox.checked = this.selectedIndices.has(index);
			checkbox.addEventListener("change", () => {
				if (checkbox.checked) {
					this.selectedIndices.add(index);
				} else {
					this.selectedIndices.delete(index);
				}
				this.updateImportButtonState();
			});

			const infoEl = itemLabel.createDiv({ cls: "readera-book-info" });
			infoEl.createDiv({ cls: "readera-book-title", text: book.title });

			const metaParts: string[] = [];
			if (book.author) {
				metaParts.push(book.author);
			}
			metaParts.push(`${book.quotes.length} quote${book.quotes.length === 1 ? "" : "s"}`);

			infoEl.createDiv({
				cls: "readera-book-meta",
				text: metaParts.join(" · "),
			});
		});
	}

	private updateImportButtonState(): void {
		const count = this.selectedIndices.size;
		this.importBtnEl.disabled = this.isImporting || count === 0;
		this.importBtnEl.setText(
			this.isImporting ? "Importing..." : count > 0 ? `Import (${count})` : "Import"
		);
	}

	private setStatus(text: string, isError: boolean): void {
		this.statusEl.setText(text);
		this.statusEl.toggleClass("readera-status-error", isError);
	}

	private async handleImport(): Promise<void> {
		if (this.isImporting || this.selectedIndices.size === 0) {
			return;
		}

		this.isImporting = true;
		this.updateImportButtonState();

		const selectedBooks = this.books.filter((_, idx) => this.selectedIndices.has(idx));

		try {
			const summary = await importBooksToVault(this.app, selectedBooks, this.settings);
			const parts = [
				`Created: ${summary.created}`,
				`Updated: ${summary.updated}`,
				`New quotes: ${summary.newQuotes}`,
			];
			if (summary.updatedNotes > 0) {
				parts.push(`Updated notes: ${summary.updatedNotes}`);
			}
			if (summary.errors.length > 0) {
				parts.push(`Errors: ${summary.errors.length}`);
			}

			new Notice(`ReadEra import complete — ${parts.join(", ")}`, 6000);
			this.close();
		} catch (error) {
			const message = error instanceof Error ? error.message : String(error);
			this.setStatus(`Import failed: ${message}`, true);
			this.isImporting = false;
			this.updateImportButtonState();
		}
	}
}
