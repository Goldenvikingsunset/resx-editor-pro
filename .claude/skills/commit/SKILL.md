---
name: commit
description: Create a well-formatted git commit for ResX Editor Pro
disable-model-invocation: true
---

Create a git commit for the current changes:

1. Run `git diff --staged` to see what is staged. If nothing is staged, review unstaged changes with `git diff` and stage only the relevant files — never use `git add .`
2. Check if any debug code, console.log statements, or TODO comments were accidentally left in
3. Write a conventional commit message:
   - Format: `type(scope): short description`
   - Types: feat, fix, refactor, test, docs, chore
   - Scope: editor, xml, translate, licence, sidebar, excel, ui
   - Example: `feat(xml): implement lossless surgical save engine`
   - Body: explain WHY the change was made, not WHAT (the diff shows what)
4. Keep subject line under 72 characters
5. Create the commit
6. Output the commit hash and message for the sprint log
