# ResX Editor Pro — Marketplace Listing Copy

## Display Name
ResX Editor Pro

## Short Description (max 120 chars)
Visual grid editor + translator for .resx/.resw files. Free localisation tool for .NET. Excel round-trip, DeepL/Google, multi-culture.

## Full Description (Marketplace — supports Markdown)

---

# ResX Editor Pro

> The `.resx` editor VS Code was missing.

Edit, translate, and manage `.resx` resource files without ever touching raw XML. Built for .NET developers on VS Code — especially those who moved from Visual Studio for Mac after its 2024 deprecation.

---

## Why ResX Editor Pro?

The most-installed `.resx` extension for VS Code (39k installs) has been dead since 2020. Every alternative has a critical flaw:

- **Tim Heuer's editor** rewrites your entire file on every save — first Git diff is a wall of noise
- **ResXpress** has no translation, no multi-file view, no Excel support
- **Visual Studio's own 2024 Resource Explorer** deletes `.Designer.cs` files

ResX Editor Pro fixes all of this.

---

## Features

### Free
- **Visual grid editor** — no raw XML. Click, type, Tab to next field
- **Inline CRUD** — add, edit, delete, duplicate entries without leaving the grid
- **Lossless saves** — only the changed `<data>` node is written. Git diffs show exactly what changed, nothing more
- **Duplicate key detection** — inline error badges, blocks save until resolved
- **Sort & filter** — A→Z, Z→A, filter by key, value, or comment
- **Toggle comment column** — hide/show the Comment column per preference
- **New file wizard** — creates a properly-formed `.resx` with correct Microsoft schema headers
- **File nesting auto-config** — offers to nest `Strings.fr.resx`, `Strings.de.resx` under `Strings.resx` in the Explorer
- **Git diff compatibility** — auto-configures `editorAssociations` so `.resx` diffs show as text, not a broken webview
- **Merge conflict detection** — safe error state with "Open as Text" button instead of silently corrupting

### Pro — £29.99/year · £79.99 lifetime

**🌍 Translate missing strings**
Connect your own DeepL or Google Translate API key. Detect which strings are missing per culture, translate in one click, preview before applying. Your API key stays in VS Code's SecretStorage — never sent to our servers.

**📊 Multi-culture grid**
All culture files side-by-side in one view. `Strings.resx`, `Strings.fr.resx`, `Strings.de.resx` — one grid, all cultures, inline editing. Missing values highlighted amber. Values identical to base (possible missed translation) highlighted yellow.

**📋 Excel round-trip**
Export all cultures to a single `.xlsx`: Key | Comment | EN | FR | DE | …
Send to your translator. Receive back. Import. Done. Every `.resx` file updated atomically.

**🔍 Missing key sidebar**
Explorer panel showing exactly which keys are missing per culture with completeness percentages. One-click to translate a specific culture.

**⚙️ Auto-generate .Designer.cs**
Regenerates the strongly-typed resource class on every save — in-process, no `resgen.exe` required. Includes the OmniSharp `.csproj` fix that VS Code skips by default.

---

## Getting Started

1. Install ResX Editor Pro
2. Open any `.resx` file — the grid activates automatically
3. Click any cell to edit. Tab to move. Ctrl+Enter to add a new row.

For Pro features, run **ResX: Enter Licence Key** from the command palette.

---

## Translation Setup (Pro)

**DeepL** (recommended — better quality, generous free tier):
1. Sign up at [deepl.com/pro-api](https://www.deepl.com/pro-api)
2. Copy your Authentication Key
3. Run **ResX: Translate Missing Strings** — you'll be prompted for the key on first use

**Google Cloud Translation**:
1. Enable the Cloud Translation API in Google Cloud Console
2. Create an API key
3. Set provider to Google in Settings → ResX Editor Pro

Your API key is stored in VS Code SecretStorage (OS keychain-backed). It never leaves your machine.

---

## Known Limitations

- `.resx` files containing only image/file references (`ResXFileRef`) are read-only in the grid — these entries are never modified
- XLIFF (`.xlf`) support is not included in v1.0 — planned for v1.1
- `.Designer.cs` generation requires manually enabling in Settings

---

[→ Get Pro licence](https://gingerturtle.dev/resx-editor-pro) · [Report an issue](https://github.com/ginger-turtle/resx-editor-pro/issues) · [Ginger Turtle](https://gingerturtle.dev)
