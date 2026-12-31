import { App, PluginSettingTab, Setting } from "obsidian";
import type ReadEraImporterPlugin from "./main";
import type { HighlightColorStyle, ReadEraPluginSettings } from "./types";

export const DEFAULT_SETTINGS: ReadEraPluginSettings = {
	targetFolder: "03 Resources/Books",
	defaultTags: ["books"],
	includePageNumbers: true,
	includeTimestamp: false,
	highlightColorStyle: "off",
};

export function parseTagsInput(raw: string): string[] {
	return raw
		.split(/[\s,]+/)
		.map((tag) => tag.trim().replace(/^#+/, ""))
		.filter((tag) => tag.length > 0);
}

export class ReadEraSettingTab extends PluginSettingTab {
	plugin: ReadEraImporterPlugin;

	constructor(app: App, plugin: ReadEraImporterPlugin) {
		super(app, plugin);
		this.plugin = plugin;
	}

	getSettingDefinitions() {
		return [
			{
				name: "Target folder",
				desc: "Vault folder where imported book notes will be saved.",
				control: {
					type: "text" as const,
					key: "targetFolder",
					placeholder: "03 Resources/Books",
					defaultValue: DEFAULT_SETTINGS.targetFolder,
				},
			},
			{
				name: "Default tags",
				desc: "Comma-separated tags added to newly created book notes (without #).",
				render: (setting: Setting) => {
					setting.addText((text) =>
						text
							.setPlaceholder("books")
							.setValue(this.plugin.settings.defaultTags.join(", "))
							.onChange(async (value) => {
								this.plugin.settings.defaultTags = parseTagsInput(value);
								await this.plugin.saveSettings();
							})
					);
				},
			},
			{
				name: "Include page numbers",
				desc: "Append page numbers to imported quotes when available.",
				control: {
					type: "toggle" as const,
					key: "includePageNumbers",
					defaultValue: DEFAULT_SETTINGS.includePageNumbers,
				},
			},
			{
				name: "Include highlight color",
				desc: "Choose how ReadEra highlight colors are styled in Markdown.",
				control: {
					type: "dropdown" as const,
					key: "highlightColorStyle",
					defaultValue: DEFAULT_SETTINGS.highlightColorStyle,
					options: {
						off: "Off (plain Markdown)",
						callout: "Callout (colored border)",
						mark: "Highlight (<mark>)",
						tag: "Inline tag (#readera/color)",
					},
				},
			},
			{
				name: "Include timestamp",
				desc: "Append the quote creation date when available in backups.",
				control: {
					type: "toggle" as const,
					key: "includeTimestamp",
					defaultValue: DEFAULT_SETTINGS.includeTimestamp,
				},
			},
		];
	}

	display(): void {
		const { containerEl } = this;
		containerEl.empty();

		new Setting(containerEl)
			.setName("Target folder")
			.setDesc("Vault folder where imported book notes will be saved.")
			.addText((text) =>
				text
					.setPlaceholder("03 Resources/Books")
					.setValue(this.plugin.settings.targetFolder)
					.onChange(async (value) => {
						this.plugin.settings.targetFolder = value.trim() || DEFAULT_SETTINGS.targetFolder;
						await this.plugin.saveSettings();
					})
			);

		new Setting(containerEl)
			.setName("Default tags")
			.setDesc("Comma-separated tags added to newly created book notes (without #).")
			.addText((text) =>
				text
					.setPlaceholder("books")
					.setValue(this.plugin.settings.defaultTags.join(", "))
					.onChange(async (value) => {
						this.plugin.settings.defaultTags = parseTagsInput(value);
						await this.plugin.saveSettings();
					})
			);

		new Setting(containerEl)
			.setName("Include page numbers")
			.setDesc("Append page numbers to imported quotes when available.")
			.addToggle((toggle) =>
				toggle
					.setValue(this.plugin.settings.includePageNumbers)
					.onChange(async (value) => {
						this.plugin.settings.includePageNumbers = value;
						await this.plugin.saveSettings();
					})
			);

		new Setting(containerEl)
			.setName("Include highlight color")
			.setDesc("Choose how ReadEra highlight colors are styled in Markdown.")
			.addDropdown((dropdown) =>
				dropdown
					.addOption("off", "Off (plain Markdown)")
					.addOption("callout", "Callout (colored border)")
					.addOption("mark", "Highlight (<mark>)")
					.addOption("tag", "Inline tag (#readera/color)")
					.setValue(this.plugin.settings.highlightColorStyle)
					.onChange(async (value) => {
						this.plugin.settings.highlightColorStyle = value as HighlightColorStyle;
						await this.plugin.saveSettings();
					})
			);

		new Setting(containerEl)
			.setName("Include timestamp")
			.setDesc("Append the quote creation date when available in backups.")
			.addToggle((toggle) =>
				toggle
					.setValue(this.plugin.settings.includeTimestamp)
					.onChange(async (value) => {
						this.plugin.settings.includeTimestamp = value;
						await this.plugin.saveSettings();
					})
			);
	}
}
