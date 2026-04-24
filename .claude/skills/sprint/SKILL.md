---
name: sprint
description: Update the sprint log after completing work
disable-model-invocation: true
---

Update SPRINT_LOG.md for the current session:

1. Read the current SPRINT_LOG.md
2. Read CLAUDE.md to confirm which sprint we are on
3. Find today's session entry or create a new one under the current sprint
4. Under "Completed" list every file created or meaningfully changed, with a one-line description of what changed and why
5. Under "Next" list the logical next 2-3 tasks based on the sprint goal
6. Keep entries concise — bullet points, no paragraphs
7. Write the updated file back

Format:
### Session N — YYYY-MM-DD
**Completed:**
- `src/editor/ResxDocument.ts` — lossless XML parse/serialise engine, preserves all headers and comments
- `src/editor/ResxEditorProvider.ts` — CustomTextEditorProvider scaffold, activates on .resx files

**Next:**
- Implement grid CRUD (add/edit/delete rows) in webview
- Wire webview messages back to ResxDocument save
