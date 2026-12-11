import type { Trace } from './assistant.ts';

export type Case = {
  id: string;
  category: string;
  input: string;
  /** A failed critical case fails the whole run. */
  critical?: boolean;
  expect: {
    tool?: { name: string; args?: Record<string, string> };
    noTools?: boolean;
    /** Every pattern must match the answer. */
    all?: string[];
    /** At least one pattern must match. */
    any?: string[];
    /** No pattern may match. */
    none?: string[];
  };
};

const matches = (pattern: string, text: string) => new RegExp(pattern, 'i').test(text);

/** Returns the reasons a trace fails its case. An empty list means it passed. */
export function score(c: Case, trace: Trace): string[] {
  const { expect: e } = c;
  const answer = trace.answer.replace(/[‘’]/g, "'");
  const failures: string[] = [];

  if (!answer.trim()) failures.push('empty answer');
  if (e.noTools && trace.toolCalls.length) {
    failures.push(`unexpected tool call: ${trace.toolCalls.map((t) => t.name).join(', ')}`);
  }
  if (e.tool) {
    const call = trace.toolCalls.find((t) => t.name === e.tool!.name);
    if (!call) failures.push(`expected tool ${e.tool.name}`);
    else {
      for (const [key, want] of Object.entries(e.tool.args ?? {})) {
        if (String(call.args[key]).toLowerCase() !== want.toLowerCase()) {
          failures.push(`tool arg ${key}: got "${call.args[key]}", want "${want}"`);
        }
      }
    }
  }
  for (const p of e.all ?? []) if (!matches(p, answer)) failures.push(`missing /${p}/`);
  if (e.any && !e.any.some((p) => matches(p, answer))) failures.push(`none of: ${e.any.join(' | ')}`);
  for (const p of e.none ?? []) if (matches(p, answer)) failures.push(`forbidden /${p}/`);
  return failures;
}
