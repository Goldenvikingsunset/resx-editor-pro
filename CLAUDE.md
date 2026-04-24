# ResX Editor Pro — Claude Code Project Context

## What This Is
A premium VS Code extension for editing, managing, and translating `.resx` resource files used in .NET localisation workflows. Built by Ginger Turtle. Monetised via LemonSqueezy licence keys (freemium model).

**Publisher ID:** `ginger-turtle`
**Extension ID:** `ginger-turtle.resx-editor-pro`
**Tagline:** "The .resx editor VS Code was missing."

## Why It Exists
The most-installed VS Code `.resx` extension (DominicVonk, 39k installs) has been dead for 67 months. Existing alternatives have critical flaws:
- Tim Heuer: lossy JSON round-trip destroys Git diffs, broken diff view, clunky UX
- ResXpress: no translation, no multi-file, no Excel round-trip
- No paid option exists in this space

## Monetisation
- **Free tier:** Core grid editor, validation, sort/filter, file creation
- **Pro tier (£29.99/year | £79.99 lifetime):** Translate (DeepL/Google), multi-culture grid, Excel round-trip, missing key detection, Designer.cs auto-gen
- **Platform:** LemonSqueezy (same stack as BC Client Navigator, Font Finder Pro, etc.)

## Tech Stack
- TypeScript (strict mode)
- VS Code Extension API — CustomTextEditorProvider
- VS Code Webview UI Toolkit (for native VS Code look/feel)
- `fast-xml-parser` — lossless XML parse/serialise
- `xlsx` (SheetJS) — Excel round-trip
- LemonSqueezy API — licence validation
- No React, no bundler complexity — vanilla TS + VS Code Webview UI Toolkit only

## Core Architectural Principle: Lossless XML
**Never rewrite the whole file.** Tim Heuer's extension does a full JSON round-trip on every save, destroying line endings, whitespace, and producing noisy Git diffs.

Our approach: parse the XML, surgically update only the modified `<data>` node(s), write back. Preserve:
- XML declaration (`<?xml version="1.0" encoding="utf-8"?>`)
- All `<resheader>` blocks
- All comments
- Existing whitespace and line endings
- `ResXFileRef` entries (images, files) — never touch these
- Attribute ordering

## Sprint Plan
| Sprint | Focus |
|--------|-------|
| 1 | Scaffold, CustomTextEditorProvider, XML parse/display |
| 2 | Full CRUD grid, validation, sort/filter, theme support |
| 3 | LemonSqueezy licence, Pro gate, command palette, walkthrough |
| 4 | DeepL translate integration, preview panel, culture detection |
| 5 | Multi-culture grid, missing keys sidebar panel |
| 6 | Excel round-trip, Designer.cs auto-generation |
| 7 | Polish, screenshots, marketplace listing, landing page |

## Coding Conventions

### TypeScript
- Strict mode always (`"strict": true` in tsconfig)
- No `any` — use `unknown` and narrow
- Result pattern for error handling — never throw from business logic
- Interfaces over type aliases for object shapes
- Barrel exports (`index.ts`) per feature folder

### VS Code Extension Patterns
- All commands registered in `extension.ts` activate function
- Command naming: `resxEditorPro.<camelCase>` (e.g. `resxEditorPro.addEntry`)
- Settings prefix: `resxEditorPro.*`
- Disposables pushed to `context.subscriptions` — never leak
- Webview content security policy always set
- `SecretStorage` for licence key — never `globalState`

### File Size Rule
- Max 150 lines per file — split into focused modules if exceeded
- Functions max 40 lines — extract helpers aggressively

### Testing
- Tests colocated: `foo.ts` → `foo.test.ts`
- Use VS Code Extension Test Runner
- Mock `vscode` namespace with `@vscode/test-electron`

## Key Files
```
src/
  extension.ts              # Activation, command registration
  editor/
    ResxEditorProvider.ts   # CustomTextEditorProvider
    ResxDocument.ts         # Lossless XML parse/serialise (CRITICAL)
    webview/
      main.js               # Webview entry (vanilla JS)
      grid.js               # Data grid component
      styles.css
  features/
    translate.ts            # DeepL/Google integration
    multiCulture.ts         # Multi-file detection & grid
    excelRoundTrip.ts       # Export/import xlsx
    missingKeys.ts          # Detection & sidebar panel
    designerGen.ts          # .Designer.cs generation
    fileNesting.ts          # Auto-configure VS Code file nesting
  licence/
    LicenceManager.ts       # LemonSqueezy validation + SecretStorage
  sidebar/
    MissingKeysProvider.ts  # TreeView data provider
```

## Sprint Log
See `SPRINT_LOG.md` for session-by-session progress.

## Do Not
- Do not use React in the webview — vanilla JS + Webview UI Toolkit only
- Do not rewrite entire XML file on save — surgical edits only
- Do not store licence key in globalState — SecretStorage only
- Do not add dependencies without checking bundle size impact
- Do not use `console.log` in production paths — use output channel
