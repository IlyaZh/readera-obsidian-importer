import { Plugin } from "obsidian";
import { ReadEraImportModal } from "./modal";
import { DEFAULT_SETTINGS, ReadEraSettingTab } from "./settings";
import type { ReadEraPluginSettings } from "./types";

export default class ReadEraImporterPlugin extends Plugin {
	settings: ReadEraPluginSettings = { ...DEFAULT_SETTINGS };

	async onload(): Promise<void> {
		await this.loadSettings();

		this.addRibbonIcon("book-open", "ReadEra: Import quotes / backup", () => {
			this.openImportModal();
		});

		this.addCommand({
			id: "import-quotes",
			name: "Import quotes / backup",
			callback: () => {
				this.openImportModal();
			},
		});

		this.addSettingTab(new ReadEraSettingTab(this.app, this));
	}

	openImportModal(): void {
		new ReadEraImportModal(this.app, this.settings).open();
	}

	async loadSettings(): Promise<void> {
		const loaded = (await this.loadData()) as Partial<ReadEraPluginSettings> | null;
		this.settings = {
			...DEFAULT_SETTINGS,
			...(loaded ?? {}),
			defaultTags: Array.isArray(loaded?.defaultTags)
				? loaded.defaultTags
				: [...DEFAULT_SETTINGS.defaultTags],
		};
	}

	async saveSettings(): Promise<void> {
		await this.saveData(this.settings);
	}
}
