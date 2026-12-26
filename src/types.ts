export type HighlightColorStyle = "off" | "callout" | "mark" | "tag";

export type HighlightColor =
	| "yellow"
	| "green"
	| "blue"
	| "red"
	| "purple"
	| "orange"
	| "gray";

export interface ReadEraQuote {
	/** Stable identifier (native ReadEra `note_uri` UUID when available) */
	id?: string;
	/** Quote text */
	text: string;
	/** Optional user comment / note attached to the quote */
	note?: string;
	/** Optional page number or location string */
	page?: number | string;
	/** Relative reading position in book (0..1) for sorting */
	position?: number;
	/** Optional highlight color name */
	color?: HighlightColor;
	/** Optional creation timestamp (epoch ms) */
	timestamp?: number;
}

export interface ReadEraBook {
	/** Book title (or cleaned filename fallback) */
	title: string;
	/** Book author(s), if present */
	author?: string;
	/** Quotes extracted from the book */
	quotes: ReadEraQuote[];
}

export interface ReadEraPluginSettings {
	/** Target folder inside the vault (e.g. "03 Resources/Books") */
	targetFolder: string;
	/** Default tags added to newly created book notes */
	defaultTags: string[];
	/** Include page number in formatted quote blocks */
	includePageNumbers: boolean;
	/** Include quote timestamp metadata in formatted quote blocks */
	includeTimestamp: boolean;
	/** How to render ReadEra highlight colors */
	highlightColorStyle: HighlightColorStyle;
}

export interface ImportSummary {
	created: number;
	updated: number;
	skipped: number;
	newQuotes: number;
	updatedNotes: number;
	errors: string[];
}
