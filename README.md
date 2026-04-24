# ResX Editor Pro

**The .resx editor VS Code was missing.**

![ResX Editor Pro](media/screenshot.png)

Edit, translate, and manage `.resx` resource files visually — no more hand-editing XML. Built for .NET localisation workflows with a lossless XML engine that produces clean Git diffs.

---

## Features

| Feature | Free | Pro |
|---|:---:|:---:|
| Visual grid editor (key / value / comment) | ✓ | ✓ |
| Inline editing with Tab navigation | ✓ | ✓ |
| Filter by key, value, or comment | ✓ | ✓ |
| Sort A→Z / Z→A | ✓ | ✓ |
| Comment column toggle | ✓ | ✓ |
| Merge conflict detection | ✓ | ✓ |
| Git diff text view (auto editorAssociations) | ✓ | ✓ |
| Create new .resx files | ✓ | ✓ |
| Missing keys sidebar panel | ✓ | ✓ |
| DeepL / Google Translate integration | — | ✓ |
| Multi-culture side-by-side grid | — | ✓ |
| Excel round-trip (export + import) | — | ✓ |
| Missing key auto-translate | — | ✓ |
| Designer.cs auto-generation on save | — | ✓ |

**Pro licence:** £29.99/year or £79.99 lifetime — [Buy at gingerturtle.dev](https://gingerturtle.dev/resx-editor-pro)

---

## Installation

1. Open VS Code
2. Press `Ctrl+Shift+X` to open the Extensions view
3. Search for **ResX Editor Pro**
4. Click **Install**

Any `.resx` file you open will automatically use the visual editor.

---

## Quick Start

1. **Open a .resx file** — ResX Editor Pro activates automatically, showing your entries in a grid
2. **Click any cell** to edit inline. Press `Tab` to move to the next field, `Escape` to cancel
3. **Press `Ctrl+Enter`** (or click `+ Add Entry`) to add a new resource string

---

## Translation Setup (Pro)

### DeepL (recommended)
1. Sign up at [deepl.com](https://www.deepl.com/pro-api) — free tier includes 500,000 characters/month
2. In VS Code Settings, set `resxEditorPro.deeplApiKey` to your API key
3. Set `resxEditorPro.translationProvider` to `deepl`
4. Open a base `.resx` file and run **ResX: Translate Missing Strings** from the Command Palette

### Google Translate
1. Enable the Cloud Translation API in your Google Cloud Console
2. Set `resxEditorPro.translationProvider` to `google`
3. Set `resxEditorPro.deeplApiKey` to your Google API key

---

## Known Limitations

- `.resw` files (UWP) are supported for editing; culture detection uses `.resx` naming conventions only
- Designer.cs generation targets the `System.Resources.ResourceManager` pattern (WinForms/WebForms); ASP.NET Core resource files use a different lookup pattern
- Excel round-trip exports key, value, and comment columns; `ResXFileRef` entries (images, icons) are skipped
- Translation is one-way (base → culture file); round-trip translation is not supported

---

## How We Handle Git Diffs

We never rewrite your entire file. Every save is a **surgical XML edit** — only the modified `<data>` node changes. This means:

- No whitespace noise in Git diffs
- XML declaration, comments, and `<resheader>` blocks are always preserved
- `ResXFileRef` entries (images, icons) are never touched

On first activation, ResX Editor Pro offers to configure VS Code so `.resx` files opened via Git (diff view, history) use the text editor — giving you clean, readable diffs.

---

## Commands

All commands are available in the Command Palette (`Ctrl+Shift+P`) under `ResX:`:

| Command | Description |
|---|---|
| `ResX: New Resource File` | Create a new .resx file with culture picker |
| `ResX: Translate Missing Strings` | Auto-translate empty strings (Pro) |
| `ResX: Open Multi-Culture View` | Side-by-side grid for all cultures (Pro) |
| `ResX: Export to Excel` | Export all cultures to .xlsx (Pro) |
| `ResX: Import from Excel` | Import changes from .xlsx (Pro) |
| `ResX: Enter Licence Key` | Activate Pro features |
| `ResX: Show Getting Started Guide` | Open the interactive walkthrough |

---

## Settings

| Setting | Default | Description |
|---|---|---|
| `resxEditorPro.translationProvider` | `deepl` | Translation API: `deepl` or `google` |
| `resxEditorPro.deeplApiKey` | — | Your DeepL or Google Translate API key |
| `resxEditorPro.generateDesignerOnSave` | `false` | Auto-generate .Designer.cs on save (Pro) |
| `resxEditorPro.designerNamespace` | — | Namespace for Designer.cs (auto-detects from .csproj if blank) |

---

## Publisher

Built by **Ginger Turtle** — makers of BC Client Navigator and Font Finder Pro.

[Buy Pro Licence](https://gingerturtle.dev/resx-editor-pro) · [Report an Issue](https://github.com/ginger-turtle/resx-editor-pro/issues)
