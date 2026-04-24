# Release Notes — ResX Editor Pro v0.9.0 (Release Candidate)

## What's in v0.9.0

### New in this release (Sprint 7)

**Comment column toggle**
The Comment column can now be shown or hidden using the "Comment ✓" / "Comment" toggle button in the toolbar. The preference is persisted in VS Code globalState and restored when you reopen the panel. Available in both the single-file editor and the Multi-Culture View.

**Merge conflict detection**
If you open a `.resx` file that contains merge conflict markers (`<<<<<<<`), the editor now shows a banner: "⚠ Merge conflict detected. Resolve conflict markers in the text editor before editing here." with an "Open as Text" button that reopens the file in the standard text editor so you can resolve the conflict.

**Entry count in status bar**
The status bar item now shows the entry count for the active file: `ResX Editor Pro — 15 entries — Pro`. The count updates automatically whenever entries are added, deleted, or the file is saved.

**Git diff auto-configuration**
On first activation, the extension prompts: "Configure VS Code so .resx files show text diffs in Git? (Recommended)". Accepting writes `{git}:/**/*.{resx}: default` to workspace `editorAssociations`, so the Git diff view shows readable text instead of the custom editor. The prompt is shown once per install (stored in globalState).

**Command palette when clauses**
File-specific commands (`Add Entry`, `Translate Missing Strings`, `Export to Excel`, `Import from Excel`, `Multi-Culture View`) are now hidden in the Command Palette unless a `.resx` or `.resw` file is active. Internal commands (`Reset File Nesting Prompt`, `Open Culture File`) are always hidden from the palette.

**README marketplace rewrite**
README now has the feature table, installation steps, quick start, translation setup guide (DeepL + Google), known limitations, full commands table, and settings reference — ready for the VS Code Marketplace listing.

---

## Pro-only features

| Feature | Description |
|---|---|
| **Translate Missing Strings** | DeepL or Google Translate — uses your own API key |
| **Multi-Culture View** | Side-by-side grid for all `.resx` cultures in one panel |
| **Excel Round-Trip** | Export all cultures to `.xlsx`, import back with surgical edits |
| **Missing Key Auto-Translate** | Batch-translate all missing strings from the sidebar |
| **Designer.cs Auto-Generation** | Generates `.Designer.cs` on save; auto-detects namespace from `.csproj` |

---

## Full feature set (cumulative across all sprints)

**Free tier**
- Visual grid editor — key / value / comment inline editing
- Tab navigation between cells, Ctrl+Enter to add row
- Filter by key, value, or comment
- Sort A→Z / Z→A
- Comment column toggle (persisted)
- Merge conflict detection with "Open as Text" fallback
- Lossless XML saves — only the changed `<data>` node is touched
- New `.resx` file wizard with culture picker
- VS Code file nesting auto-config for culture variants
- Git diff auto-configuration (editorAssociations)
- Missing keys sidebar panel
- Entry count + licence tier in status bar

**Pro tier** (requires licence key from gingerturtle.dev)
- Everything in Free
- DeepL / Google Translate integration
- Multi-culture side-by-side grid with auto-refresh on save
- Excel round-trip (export + import)
- Missing key batch translation
- Designer.cs auto-generation on save
- Offline grace period — validates against stored key when network is unavailable

---

## Known issues / pre-release caveats

- `LicenceManager.isPro()` is currently hardcoded to return `true` for VSIX testing purposes. This must be reverted before the public marketplace listing.
- `media/screenshot.png` is a placeholder — actual screenshots are needed for the marketplace listing.
- The walkthrough step markdown files (`media/walkthrough/`) contain placeholder content.
- `.resw` culture detection uses `.resx` naming patterns (e.g. `file.de.resw` would be detected).

---

## What's planned for v1.1

- **Find & replace across workspace** — search all `.resx` files in a project simultaneously
- **Bulk operations** — multi-select rows to delete, duplicate, or export a subset
- **Key prefix grouping** — collapse entries with a common prefix (e.g. `Validation.*`)
- **Inline spell-check** — flag potential typos in values
- **Compare cultures** — diff view between two culture files
- **ASP.NET Core Designer.cs** — `IStringLocalizer`-compatible output option
- **Collaboration mode** — comment threads per entry (stored in a `.resxmeta` sidecar)

---

*Built by Ginger Turtle · [gingerturtle.dev/resx-editor-pro](https://gingerturtle.dev/resx-editor-pro)*
