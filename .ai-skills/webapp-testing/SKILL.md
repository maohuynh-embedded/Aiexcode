---
name: webapp-testing
description: Test a web app in a browser with Playwright: screenshots, clicks, forms, console errors; kiểm thử web, trình duyệt, e2e, playwright
---
Use Playwright scripts (Python or Node) to check a local web app.

1. Start the server first (in the background) and wait until the port answers.
2. Script pattern: launch chromium headless → `page.goto(url)` → `page.wait_for_load_state("networkidle")` → act → assert → screenshot.
3. **Reconnaissance first** for dynamic apps: take a screenshot or read `page.content()` to find real selectors, then act. Prefer role/text selectors (`get_by_role("button", name="Save")`) over brittle CSS.
4. Collect console errors and failed requests (`page.on("console")`, `page.on("requestfailed")`).
5. Use explicit waits for elements, not fixed sleeps.
6. Close the browser and stop the server at the end.

Report what was checked, what failed (with the screenshot path and error text).

Adapted from Anthropic's webapp-testing skill (Apache-2.0).

Design the cases first (positive, negative, boundary; equivalence classes, decision tables, state transitions; MC/DC when required): see test-case-design.
