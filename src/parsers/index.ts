import type { ReadEraBook } from "../types";
import { parseBackupArchive } from "./backupParser";
import { parseTextExport } from "./txtParser";

function isZipSignature(bytes: Uint8Array): boolean {
	return (
		bytes.length >= 4 &&
		bytes[0] === 0x50 &&
		bytes[1] === 0x4b &&
		(bytes[2] === 0x03 || bytes[2] === 0x05) &&
		(bytes[3] === 0x04 || bytes[3] === 0x06)
	);
}

export function parseImportFile(fileName: string, buffer: ArrayBuffer): ReadEraBook[] {
	const bytes = new Uint8Array(buffer);
	const lowerName = fileName.toLowerCase();

	if (isZipSignature(bytes) || lowerName.endsWith(".bak") || lowerName.endsWith(".zip")) {
		return parseBackupArchive(bytes);
	}

	const text = new TextDecoder("utf-8").decode(bytes);
	return parseTextExport(text, fileName);
}
