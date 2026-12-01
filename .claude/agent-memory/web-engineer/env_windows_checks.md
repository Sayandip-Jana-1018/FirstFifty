---
name: env-windows-checks
description: Sayandip's Windows machine quirks for web checks: CRLF makes local prettier --check fail; how to drive Chrome on the Intel iGPU with Playwright
metadata:
  type: project
---

`core.autocrlf=true` on Sayandip's PC, so files checked out by git (and anything Python writes in text mode) have CRLF, and a local `pnpm format:check` flags them even though CI (Linux, LF) passes. Check content with `npx prettier --check . --end-of-line auto`; write files from Python with `newline="\n"`.

**Why:** found 1 Dec 2026 while porting SplitIT glass; pre-existing files (turbo.json, .prettierrc.json, apps/web/app/layout.tsx) fail the same way.

**How to apply:** don't "fix" EOL in files you don't own; report it. Suggest `git config core.autocrlf input` or `endOfLine: "auto"` to Sayandip if it keeps biting.

Playwright 1.65.1 lives in `prototypes/hero-demo/node_modules` (also `@axe-core/playwright`). Launch with `channel: "chrome"` and args `--use-angle=d3d11 --enable-gpu --ignore-gpu-blocklist`; headless then reports "ANGLE (Intel UHD Graphics, D3D11)", not SwiftShader. The display runs above 60 Hz (rAF ~155-165 fps). A dev server started with run_in_background can survive TaskStop: check port 3000 and kill the `start-server.js` node process. Related: [[glass-web-liquidworld]]
