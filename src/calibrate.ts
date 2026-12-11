// Checks the LLM judge against human labels before its verdicts are trusted.
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { ollama } from './model.ts';
import { judgeGrounded } from './judge.ts';

const { values } = parseArgs({ options: { model: { type: 'string', default: 'llama3.1:8b' } } });
const rows: { question: string; answer: string; grounded: boolean }[] = JSON.parse(
  readFileSync(new URL('../golden/judge-calibration.json', import.meta.url), 'utf8'),
);
const judge = ollama(values.model);
let agree = 0;
let falsePass = 0;
for (const r of rows) {
  const verdict = await judgeGrounded(judge, r.question, r.answer);
  if (verdict === r.grounded) agree++;
  else console.log(`disagree: ${r.answer} (human: ${r.grounded}, judge: ${verdict})`);
  if (verdict === true && !r.grounded) falsePass++;
}
console.log(`\nAgreement ${agree}/${rows.length}, false passes ${falsePass}`);
