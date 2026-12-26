# ReadEra Importer

Import book quotes, highlights, and notes from **ReadEra** backups (`.bak` / `.zip`) and single-book text exports (`.txt` / `.md`) into your Obsidian vault.

Built to work identically on **Desktop (Windows, macOS, Linux)** and **Mobile (Android, iOS)** using only the Obsidian Vault API — so plugins like **Self-hosted LiveSync (CouchDB)** automatically sync imported notes across all your devices.

## Features

- **Cross-platform (`isDesktopOnly: false`)**: Zero Node.js or Electron dependencies. Uses standard file input and pure JavaScript (`fflate`) for unpacking backups.
- **Two input formats**:
  - **ReadEra library backup** (`.bak` / `.zip`) — supports both current ReadEra / ReadEra Premium (`docs_*.json`) and legacy (`library.json`) backup structures, with a book selection checklist and quote counter.
  - **Single-book text/Markdown export** (`.txt` / `.md`) from ReadEra's *Share quotes* feature (supports English and Russian exports).
- **Idempotent, non-destructive sync**:
  - Never overwrites your personal notes outside `<!-- readera:start -->` / `<!-- readera:end -->`.
  - Preserves your custom YAML frontmatter fields and tags, updating only `updated`.
  - Deduplicates quotes in `O(N + M)` time using compact hidden anchors (`<!-- rq:<id> -->`) backed by ReadEra's native quote UUID.
  - Automatically updates a quote's `*Note: ...*` line when you add or edit a comment in ReadEra, without duplicating the quote.
  - Skips writing unchanged files to avoid unnecessary sync revisions.
- **Flexible highlight styling**: Choose between plain Markdown (`Off`), colored Obsidian callouts (`Callout`), `<mark>` highlights, or inline tags (`#readera/<color>`).

## Generated Note Template

```markdown
---
title: "Database Internals"
author: "Alex Petrov"
source: readera
updated: 2026-12-22
tags:
  - books
---

## My Notes
<!-- Your personal thoughts, summary, and links — the plugin never modifies this section -->

## ReadEra Quotes
<!-- readera:start -->
> B-Trees optimize read performance on disk.
> *Note: Compare with LSM-Trees*
> *(p. 42)*
<!-- rq:f484abaa-56c7-4a33-8cc0-de8390596721 -->

---
<!-- readera:end -->
```

## Usage

1. Open the Command Palette and run **ReadEra Importer: Import quotes / backup** (or click the book icon in the left ribbon).
2. Choose a `.bak` / `.zip` backup or a `.txt` / `.md` quote export.
3. For multi-book backups, select the books you want to import (or use **Select all**).
4. Click **Import**. A notice summarizes created notes, updated notes, new quotes, and updated comments.

## Settings

| Setting | Default | Description |
| --- | --- | --- |
| **Target folder** | `03 Resources/Books` | Vault folder where book notes are created and updated. |
| **Default tags** | `books` | Comma-separated tags added to newly created book notes. |
| **Include page numbers** | `true` | Append `*(p. N)*` to imported quotes when available. |
| **Include highlight color** | `Off` | Style ReadEra highlight colors as `Off`, `Callout`, `Highlight (<mark>)`, or `Inline tag`. |
| **Include timestamp** | `false` | Append the quote creation date when available in backups. |

## Installation

### Manual Installation

1. Download `main.js`, `manifest.json`, and `styles.css` from the latest GitHub Release (or build locally with Docker — see below).
2. Copy all three files into `<YourVault>/.obsidian/plugins/readera-importer/`.
3. Reload Obsidian and enable **ReadEra Importer** under **Settings → Community plugins**.

### Via BRAT (Beta Reviewers Auto-update Tester)

1. Install the **BRAT** plugin from Community Plugins.
2. Open BRAT settings → **Add Beta plugin** and enter this repository's GitHub URL.

## Development (Docker-only, no host Node/npm required)

All dependencies, TypeScript checks, tests, and builds run inside Docker using a named volume for `node_modules`:

```bash
# Type-check with TypeScript (strict mode)
docker compose run --rm typecheck

# Run Vitest unit tests
docker compose run --rm test

# Build production bundle into dist/ (main.js, manifest.json, styles.css)
docker compose run --rm build

# Start watch mode during development
docker compose up dev
```

After `docker compose run --rm build`, copy the contents of `dist/` into `<YourVault>/.obsidian/plugins/readera-importer/`.

## License

MIT — see [LICENSE](LICENSE).
