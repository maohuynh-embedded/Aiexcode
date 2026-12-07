---
name: log-analysis
description: Analyze logs and test output to find failures fast: grep, awk, timestamps, first error, patterns, statistics; phân tích log, đọc log, tìm lỗi trong log
---
1. **Find the first real error**, not the last: `grep -n -m1 -iE "error|fail|fatal|panic|exception|assert" run.log`, then read 30 lines before it (`sed -n 'N-30,N+10p'`).
2. **Narrow down**: filter by component, time window or ID (`awk '$2 >= "10:15:00" && $2 <= "10:16:00"'`).
3. **Count patterns**: `grep -oE "ERROR [A-Za-z_]+" run.log | sort | uniq -c | sort -rn | head`.
4. **Compare good vs. bad runs**: normalize timestamps/addresses (`sed -E 's/[0-9:.]{8,}//g'`), then `diff`.
5. **Timing**: compute gaps between events to find hangs and timeouts.
6. **Big logs on a local model**: never read the whole file; grep, then read slices around hits; summarize each slice.
7. **Make it reusable**: put the useful filters into a script (`scripts/check_log.py`) that prints a short pass/fail summary – then CI can run it.

Report: first failure with line number, likely cause, evidence lines, and the next check to confirm.
