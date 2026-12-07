// Pure helpers for shell output (no vscode import).

/** Keeps the end of a growing output, cut at a line start when possible. */
export function tailBuffer(text: string, max: number): string {
  if (text.length <= max) return text;
  const cut = text.slice(text.length - max);
  const nl = cut.indexOf("\n");
  return nl >= 0 && nl < 2000 ? cut.slice(nl + 1) : cut;
}

/** What the model gets back from run_command. */
export function formatRun(
  r: { code: number | null; output: string; background?: boolean; stopped?: boolean; timedOut?: boolean },
  jobId: string,
  clipFn: (s: string) => string,
): string {
  const out = clipFn(r.output.trim());
  if (r.stopped) return `Stopped by the user.\n${out}`;
  if (r.background) {
    const why = r.timedOut ? "It did not finish in time, so it" : "It";
    return `${why} keeps running in the background as job "${jobId}". Use command_output with this job_id to read new output, and stop_command to end it.\nOutput so far:\n${out || "(none yet)"}`;
  }
  return `exit code ${r.code ?? "?"}\n${out}`;
}
