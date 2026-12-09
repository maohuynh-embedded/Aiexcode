---
name: test-reporting
description: Test reports: collect UT/IT/HIL results (JUnit XML, Cantata, pytest, ctest), coverage numbers, requirement traceability, pass/fail trends; generate HTML/Markdown/Excel/PDF reports and summaries for reviews and ASPICE evidence; báo cáo test, report kiểm thử
---
1. **Collect machine-readable results** from every runner: JUnit XML (`pytest --junitxml`, `ctest --output-junit`, `gtest --gtest_output=xml`, Unity/Ceedling junit plugin, Cantata XML/CSV export, twister), coverage (Cobertura XML, lcov `.info`, gcovr JSON, Cantata coverage report).
2. **Normalize** into one table: suite, test, result (pass/fail/skip/error), duration, message, requirement/issue IDs (from test names, tags or a mapping file), build/commit, date.
3. **Summarize**: totals and pass rate, NEW failures vs previous run, flaky tests (alternating), slowest tests, coverage per module vs target, requirements without passing tests.
4. **Render** for the audience: Markdown/HTML for developers (links to logs), Excel for managers/QA (one sheet per suite + summary), PDF for audits/release (with version, date, tool versions, environment, sign-off).
5. **Publish**: CI artifact, Confluence/Jira comment (see jira-report-bot), Teams/Slack summary with a link.
6. **Evidence (ASPICE/ISO 26262)**: report must identify the software version, test specification version, environment, pass/fail per test case, deviations, and the reviewer; keep it reproducible (same command → same report).

Never edit results by hand; fix the test or document the deviation.
