# Medium Launch Article — Draft

**Title:** I built the .resx editor VS Code never had (and why the existing ones all fail)

**Subtitle:** The most-installed .resx extension has been dead for 5 years. Here's what I built instead.

**Tags:** vscode, dotnet, productivity, programming, tools

---

## Hook (first 3 sentences — visible before "read more")

The most-installed `.resx` editor for VS Code has 39,000 installs and hasn't been updated since September 2020. The second-most-popular one rewrites your entire file on every save — meaning your first Git diff after any edit is a wall of red and green noise. I spent a weekend building the replacement I actually wanted.

---

## Section 1: The Problem

Start with the pain: .NET developers on VS Code have no good option for editing `.resx` files. Explain what `.resx` files are (1 paragraph — assume non-.NET readers). Then run through the failures of each existing option:

- DominicVonk: dead since 2020, no validation, no sort, no translate
- Tim Heuer: full-file JSON round-trip on save = Git diff destruction. Show a screenshot of a noisy diff vs a surgical diff.
- ResXpress: functional but no translate, no multi-file, no Excel
- Microsoft's own 2024 Visual Studio Resource Explorer: deletes Designer.cs. Link to the GitHub issue.

End the section with: "And then Visual Studio for Mac was deprecated in 2024, pushing macOS .NET developers onto VS Code with no viable .resx solution."

## Section 2: The Design Decisions

**The lossless save rule.** Explain why rewriting the whole file is wrong. Show the fast-xml-parser surgical node approach in a code snippet. This is the technical differentiator and shows craft.

**User's own API key.** Explain why not bundling translation credits was the right call — no server costs, no data privacy concerns, no throttling per-user. DeepL free tier is generous for dev use.

**No React in the webview.** Vanilla JS + VS Code Webview UI Toolkit. Why: bundle size, startup time, native theming for free.

## Section 3: What It Does (with GIFs)

Walk through the features with screenshots/GIFs:
1. Opening a .resx file → grid appears (replace raw XML screenshot)
2. Inline editing with Tab navigation
3. "Translate Missing" → culture picker → DeepL preview panel → Apply
4. Multi-culture grid side-by-side
5. Export to Excel / import back
6. Missing keys sidebar with completion percentages

## Section 4: The Technical Bit (for developers)

- CustomTextEditorProvider approach and the Tab Groups API workaround for `activeTextEditor` being undefined on custom editors
- esbuild bundling pattern for VS Code extensions with npm deps
- LemonSqueezy licence key + SecretStorage pattern

Keep this section concise — 3 paragraphs. Link to the GitHub repo.

## Section 5: The Business Model

Be transparent: freemium, £29.99/year, built by one person in 7 sprints with Claude Code. 

The pitch: .NET developers already pay for Rider (£69/year), ReSharper, VS subscriptions. This audience pays for tooling. The free tier is genuinely useful; Pro is for teams doing serious localisation work.

## Closing

"If you work with .resx files, install it and let me know what's missing."

Link to: Marketplace listing, Pro licence page, GitHub issues.

---

## Screenshot/GIF Brief

Produce these before publishing:

1. **Hero GIF** (use as article header): Open simple.resx → grid appears immediately with all 15 entries. Duration: 4 seconds.

2. **Git diff comparison** (static, side-by-side): Left: Tim Heuer's extension diff (whole file changed). Right: ResX Editor Pro diff (one `<value>` node). Label them clearly.

3. **Translate flow GIF**: Click Translate → culture picker → DeepL preview table → Apply → grid updates. Duration: 8 seconds.

4. **Multi-culture grid screenshot**: simple.resx open with EN | DE | FR columns. DE "Greeting" cell highlighted amber (missing). Caption: "All cultures in one view."

5. **Missing keys sidebar screenshot**: Tree showing "DE — 1 missing > Greeting" and "FR — complete ✓". Caption: "Always know what's untranslated."

6. **Excel round-trip screenshot**: The exported .xlsx open in Excel showing Key | Comment | simple | DE | FR columns.

Tools: Use VS Code screen recorder or ShareX for GIFs. Keep GIFs under 5MB — optimise with ezgif.com.
