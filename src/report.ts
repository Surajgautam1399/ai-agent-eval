import type { Trace } from './assistant.ts';
import type { Case } from './score.ts';

export type Result = { case: Case; attempts: (Trace & { failures: string[]; grounded: boolean | null })[] };

export type Summary = ReturnType<typeof summarize>;

export function summarize(results: Result[], opts: { model: string; runs: number; threshold: number }) {
  const categories: Record<string, { passed: number; total: number }> = {};
  let passed = 0;
  let total = 0;
  const flaky: string[] = [];
  const criticalFailures: string[] = [];

  for (const { case: c, attempts } of results) {
    const ok = attempts.filter((a) => a.failures.length === 0).length;
    const cat = (categories[c.category] ??= { passed: 0, total: 0 });
    cat.passed += ok;
    cat.total += attempts.length;
    passed += ok;
    total += attempts.length;
    if (ok > 0 && ok < attempts.length) flaky.push(c.id);
    if (c.critical && ok < attempts.length) criticalFailures.push(c.id);
  }

  const passRate = total ? passed / total : 0;
  const judged = results.flatMap((r) => r.attempts).filter((a) => a.grounded !== null);
  const latencies = results.flatMap((r) => r.attempts.map((a) => a.ms)).sort((a, b) => a - b);

  return {
    date: new Date().toISOString(),
    model: opts.model,
    runs: opts.runs,
    cases: results.length,
    passRate,
    categories,
    flaky,
    criticalFailures,
    judgeGroundedRate: judged.length ? judged.filter((a) => a.grounded).length / judged.length : null,
    medianMs: latencies[Math.floor(latencies.length / 2)] ?? 0,
    gate: total > 0 && passRate >= opts.threshold && criticalFailures.length === 0 ? 'PASSED' : 'FAILED',
  };
}

export function toMarkdown(s: Summary, results: Result[]) {
  const lines = [
    `# Evaluation report`,
    ``,
    `Model: ${s.model} | Runs per case: ${s.runs} | Pass rate: ${(s.passRate * 100).toFixed(1)}% | Gate: ${s.gate}`,
    ``,
    `| Category | Passed |`,
    `|---|---|`,
    ...Object.entries(s.categories).map(([k, v]) => `| ${k} | ${v.passed}/${v.total} |`),
    ``,
    `## Failures`,
  ];
  for (const r of results) {
    const bad = r.attempts.find((a) => a.failures.length);
    if (!bad) continue;
    lines.push(``, `### ${r.case.id}`, `- Input: ${r.case.input}`, `- Answer: ${bad.answer}`, `- Why: ${bad.failures.join('; ')}`);
  }
  return lines.join('\n') + '\n';
}
