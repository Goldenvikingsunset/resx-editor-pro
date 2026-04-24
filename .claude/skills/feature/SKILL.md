---
name: feature
description: Implement a new feature for ResX Editor Pro end-to-end
disable-model-invocation: true
---

Implement the feature: $ARGUMENTS

Steps:
1. Read CLAUDE.md and SPRINT_LOG.md to understand current sprint context
2. Check conventions skill — confirm the approach follows all rules before writing any code
3. Identify which file(s) in src/ this feature belongs to based on the architecture in CLAUDE.md
4. If the feature touches the XML save path, use the xml-specialist subagent to validate the approach first
5. If the feature touches VS Code API (CustomTextEditorProvider, TreeView, SecretStorage), use the vscode-api-specialist subagent
6. Implement the feature:
   - Keep each file under 150 lines
   - Keep each function under 40 lines
   - No any types
   - Follow the lossless XML rule if touching ResxDocument.ts
7. Write a colocated test file covering the core logic
8. Run `npm run compile` to confirm no TypeScript errors
9. Update SPRINT_LOG.md with what was completed and what is next
