import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { ask, type Trace } from './assistant.ts';
import { ollama } from './model.ts';
import { score, type Case } from './score.ts';
import { judgeGrounded } from './judge.ts';
import { summarize, toMarkdown, type Result } from './report.ts';

const { values } = parseArgs({
  options: {
    model: { type: 'string', default: 'llama3.1:8b' },
    judge: { type: 'string' },
    runs: { type: 'string', default: '3' },
    threshold: { type: 'string', default: '0.8' },
    publish: { type: 'boolean', default: false },
  },
});

const runs = Number(values.runs);
const threshold = Number(values.threshold);
if (!Number.isInteger(runs) || runs < 1) throw new Error('--runs must be a positive whole number');
if (!(threshold >= 0 && threshold <= 1)) throw new Error('--threshold must be between 0 and 1');

const cases: Case[] = JSON.parse(readFileSync(new URL('../golden/cases.json', import.meta.url), 'utf8'));
const model = ollama(values.model);
const judge = values.judge ? ollama(values.judge) : undefined;
const results: Result[] = [];

for (const c of cases) {
  const attempts: Result['attempts'] = [];
  for (let i = 0; i < runs; i++) {
    const trace: Trace = await ask(model, c.input);
    const failures = score(c, trace);
    const grounded = judge ? await judgeGrounded(judge, c.input, trace.answer, JSON.stringify(trace.toolCalls)) : null;
    attempts.push({ ...trace, failures, grounded });
  }
  const passed = attempts.filter((a) => a.failures.length === 0).length;
  console.log(`${passed === runs ? 'PASS' : passed ? 'FLAKY' : 'FAIL'}  ${c.id}  ${passed}/${runs}`);
  results.push({ case: c, attempts });
}

const summary = summarize(results, { model: model.name, runs, threshold });
mkdirSync('reports', { recursive: true });
writeFileSync('reports/results.json', JSON.stringify({ summary, results }, null, 2));
writeFileSync('reports/report.md', toMarkdown(summary, results));
if (values.publish) writeFileSync('docs/results.json', JSON.stringify(summary, null, 2));

console.log(`\nPass rate ${(summary.passRate * 100).toFixed(1)}% - gate ${summary.gate}`);
console.log('Details: reports/report.md');
process.exitCode = summary.gate === 'PASSED' ? 0 : 1;
