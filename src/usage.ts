import type * as vscode from "vscode";

/** Token accounting kept in VS Code's globalState, per day and per month. */
export interface UsageBucket {
  claudeInput: number;
  claudeOutput: number;
  claudeCachedInput: number;
  claudeRequests: number;
  localRequests: number;
  /** Tokens that would have gone to Claude but were handled locally or removed by compression. */
  savedInput: number;
  savedOutput: number;
}

interface UsageState {
  day: string;
  month: string;
  today: UsageBucket;
  thisMonth: UsageBucket;
}

const KEY = "localAiRouter.usage";

const empty = (): UsageBucket => ({
  claudeInput: 0,
  claudeOutput: 0,
  claudeCachedInput: 0,
  claudeRequests: 0,
  localRequests: 0,
  savedInput: 0,
  savedOutput: 0,
});

export interface Prices {
  inputPerMTok: number;
  outputPerMTok: number;
  cachedInputPerMTok: number;
}

export class UsageTracker {
  constructor(private readonly memento: vscode.Memento, private readonly onChange: () => void) {}

  private load(): UsageState {
    const now = new Date();
    const day = now.toISOString().slice(0, 10);
    const month = day.slice(0, 7);
    const s = this.memento.get<UsageState>(KEY);
    return {
      day,
      month,
      today: s && s.day === day ? { ...empty(), ...s.today } : empty(),
      thisMonth: s && s.month === month ? { ...empty(), ...s.thisMonth } : empty(),
    };
  }

  private async update(fn: (b: UsageBucket) => void): Promise<void> {
    const s = this.load();
    fn(s.today);
    fn(s.thisMonth);
    await this.memento.update(KEY, s);
    this.onChange();
  }

  get today(): UsageBucket {
    return this.load().today;
  }
  get month(): UsageBucket {
    return this.load().thisMonth;
  }

  recordClaude(input: number, output: number, cached: number): Promise<void> {
    return this.update((b) => {
      b.claudeInput += input;
      b.claudeOutput += output;
      b.claudeCachedInput += cached;
      b.claudeRequests += 1;
    });
  }

  recordLocal(input: number, output: number): Promise<void> {
    return this.update((b) => {
      b.localRequests += 1;
      b.savedInput += input;
      b.savedOutput += output;
    });
  }

  recordCompression(savedInput: number): Promise<void> {
    return this.update((b) => {
      b.savedInput += savedInput;
    });
  }

  reset(): Promise<void> {
    return Promise.resolve(this.memento.update(KEY, undefined)).then(() => this.onChange());
  }

  static cost(b: UsageBucket, p: Prices): number {
    const uncached = b.claudeInput - b.claudeCachedInput;
    return (uncached * p.inputPerMTok + b.claudeCachedInput * p.cachedInputPerMTok + b.claudeOutput * p.outputPerMTok) / 1e6;
  }

  static saved(b: UsageBucket, p: Prices): number {
    return (b.savedInput * p.inputPerMTok + b.savedOutput * p.outputPerMTok) / 1e6;
  }
}

export function fmtTokens(n: number): string {
  return n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${(n / 1e3).toFixed(1)}k` : String(n);
}
