// Shell commands of the agent: live output, stop, and background jobs (dev servers, watchers).
import { ChildProcess, spawn } from "child_process";
import { tailBuffer } from "./shellCore";

export interface Job {
  id: string;
  command: string;
  started: number;
  /** Exit code once it ended (null: killed by a signal). */
  exit?: number | null;
  /** Output kept for the model (tail of the full output). */
  output: string;
  /** Output already returned by command_output. */
  read: number;
  background: boolean;
}

interface Running {
  job: Job;
  child: ChildProcess;
  /** Resolves the foreground wait early: "background" or "stopped". */
  release?: (why: "background" | "stopped") => void;
}

export interface RunResult {
  code: number | null;
  output: string;
  /** Still running: moved to the background (by the user, the model or the start timeout). */
  background?: boolean;
  stopped?: boolean;
  timedOut?: boolean;
}

const MAX_KEEP = 200_000;

/** Starts and tracks shell commands. One per window; kills everything on dispose. */
export class ProcessManager {
  private readonly running = new Map<string, Running>();
  private readonly ended: Job[] = [];
  private seq = 1;
  /** Called when the list of background jobs changes (for the chat's job bar). */
  onJobsChanged?: () => void;

  /**
   * Runs `command` in `cwd`. `onOutput` gets live output. With `background`, returns after `settleMs`
   * with the first output while the process keeps running. A foreground command that passes
   * `timeoutMs` is moved to the background (not killed), so long builds and servers survive.
   */
  run(
    id: string,
    command: string,
    cwd: string,
    opts: { onOutput?: (chunk: string) => void; signal?: AbortSignal; background?: boolean; settleMs?: number; timeoutMs?: number },
  ): Promise<RunResult> {
    const win = process.platform === "win32";
    const child = spawn(command, {
      cwd,
      shell: true,
      detached: !win, // own process group, so stop also ends its children (npm → node → ...)
      env: { ...process.env, CI: "1", FORCE_COLOR: "0", NO_COLOR: "1" },
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true,
    });
    const job: Job = { id, command, started: Date.now(), output: "", read: 0, background: Boolean(opts.background) };
    const entry: Running = { job, child };
    this.running.set(id, entry);
    const onData = (b: Buffer) => {
      const s = b.toString("utf8").replace(/\x1b\[[0-9;?]*[A-Za-z]/g, "");
      const before = job.output.length;
      job.output = tailBuffer(job.output + s, MAX_KEEP);
      job.read = Math.max(0, job.read - (before + s.length - job.output.length));
      opts.onOutput?.(s);
    };
    child.stdout?.on("data", onData);
    child.stderr?.on("data", onData);

    return new Promise<RunResult>((resolve) => {
      let done = false;
      const finish = (r: RunResult) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        resolve(r);
      };
      entry.release = (why) => {
        if (why === "background") {
          job.background = true;
          job.read = job.output.length;
          this.onJobsChanged?.();
          finish({ code: null, output: job.output, background: true });
        } else finish({ code: null, output: job.output, stopped: true });
      };
      const timer = setTimeout(
        () => {
          if (opts.background) entry.release?.("background");
          else {
            entry.release?.("background");
            done = true;
          }
        },
        opts.background ? (opts.settleMs ?? 4000) : (opts.timeoutMs ?? 120_000),
      );
      if (!opts.background && opts.timeoutMs) {
        // mark timed out on the result given by release
        const orig = entry.release;
        entry.release = (why) => {
          if (why === "background" && !done) {
            job.background = true;
            job.read = job.output.length;
            this.onJobsChanged?.();
            finish({ code: null, output: job.output, background: true, timedOut: true });
          } else orig?.(why);
        };
      }
      opts.signal?.addEventListener("abort", () => {
        if (!job.background) this.kill(id);
      });
      child.on("error", (err) => {
        job.output += `\n${err.message}`;
      });
      child.on("close", (code) => {
        job.exit = code;
        this.running.delete(id);
        if (job.background) {
          this.ended.unshift(job);
          this.ended.splice(20);
          this.onJobsChanged?.();
        }
        finish({ code, output: job.output });
      });
    });
  }

  /** Moves a running foreground command to the background. */
  detach(id: string): boolean {
    const r = this.running.get(id);
    if (!r || r.job.background) return false;
    r.release?.("background");
    return true;
  }

  kill(id: string): boolean {
    const r = this.running.get(id);
    if (!r) return false;
    const pid = r.child.pid;
    try {
      if (process.platform === "win32" && pid) spawn("taskkill", ["/pid", String(pid), "/T", "/F"], { windowsHide: true });
      else if (pid) process.kill(-pid, "SIGTERM");
      else r.child.kill();
    } catch {
      r.child.kill();
    }
    // Hard kill if it ignores SIGTERM.
    setTimeout(() => {
      if (this.running.has(id) && pid && process.platform !== "win32") {
        try {
          process.kill(-pid, "SIGKILL");
        } catch {
          // gone
        }
      }
    }, 3000);
    if (!r.job.background) r.release?.("stopped");
    return true;
  }

  get(id: string): Job | undefined {
    return this.running.get(id)?.job ?? this.ended.find((j) => j.id === id);
  }

  /** New output of a job since the last read, and whether it still runs. */
  readNew(id: string): { job?: Job; text: string; running: boolean } {
    const job = this.get(id);
    if (!job) return { text: "", running: false };
    const text = job.output.slice(job.read);
    job.read = job.output.length;
    return { job, text, running: this.running.has(id) };
  }

  /** Background jobs, running first. */
  jobs(): { id: string; command: string; running: boolean; exit?: number | null }[] {
    const run = [...this.running.values()].filter((r) => r.job.background).map((r) => ({ id: r.job.id, command: r.job.command, running: true }));
    return [...run, ...this.ended.slice(0, 5).map((j) => ({ id: j.id, command: j.command, running: false, exit: j.exit }))];
  }

  nextId(): string {
    return `job${this.seq++}`;
  }

  dispose(): void {
    for (const id of [...this.running.keys()]) this.kill(id);
  }
}
