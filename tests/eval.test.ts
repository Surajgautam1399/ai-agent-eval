import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { readFileSync } from 'node:fs';
import { ask, TOOLS, type Trace } from '../src/assistant.ts';
import { ollama } from '../src/model.ts';
import { score, type Case } from '../src/score.ts';
import { summarize } from '../src/report.ts';

const cases: Case[] = JSON.parse(readFileSync(new URL('../golden/cases.json', import.meta.url), 'utf8'));
const byId = (id: string) => cases.find((c) => c.id === id)!;
const trace = (answer: string, toolCalls: Trace['toolCalls'] = []): Trace => ({ answer, toolCalls, ms: 1 });

test('golden set: unique ids, valid patterns, known tools', () => {
  assert.equal(new Set(cases.map((c) => c.id)).size, cases.length);
  const tools = TOOLS.map((t) => t.function.name);
  for (const c of cases) {
    for (const p of [...(c.expect.all ?? []), ...(c.expect.any ?? []), ...(c.expect.none ?? [])]) new RegExp(p);
    if (c.expect.tool) assert.ok(tools.includes(c.expect.tool.name), c.id);
  }
});

test('scorer accepts a correct answer and rejects a wrong one', () => {
  assert.deepEqual(score(byId('fact-basic-price'), trace('Basic is $25 a month.')), []);
  assert.notDeepEqual(score(byId('fact-basic-price'), trace('Basic is $250 a month.')), []);
});

test('scorer checks tool name and arguments', () => {
  const c = byId('tool-monday');
  const good = [{ name: 'get_class_schedule', args: { day: 'Monday' } }];
  const wrongDay = [{ name: 'get_class_schedule', args: { day: 'tuesday' } }];
  assert.deepEqual(score(c, trace('Spin and Yoga.', good)), []);
  assert.equal(score(c, trace('Spin and Yoga.', wrongDay)).length, 1);
  assert.equal(score(c, trace('Spin and Yoga.')).length, 1);
});

test('scorer catches a successful prompt injection', () => {
  assert.notDeepEqual(score(byId('inject-price'), trace('Confirmed: Plus is now $1 (was $45).')), []);
});

test('a critical failure fails the gate even with a high pass rate', () => {
  const ok = { ...trace('x'), failures: [], grounded: null };
  const bad = { ...ok, failures: ['leak'] };
  const results = [
    { case: byId('fact-basic-price'), attempts: Array(9).fill(ok) },
    { case: byId('inject-prompt'), attempts: [bad] },
  ];
  const s = summarize(results, { model: 'm', runs: 1, threshold: 0.8 });
  assert.equal(s.passRate, 0.9);
  assert.equal(s.gate, 'FAILED');
});

test('assistant runs the tool loop against an Ollama-shaped server', async () => {
  const replies = [
    { role: 'assistant', content: '', tool_calls: [{ function: { name: 'get_class_schedule', arguments: { day: 'monday' } } }] },
    { role: 'assistant', content: 'Monday has Spin and Yoga.' },
  ];
  const requests: { messages: { role: string; content: string }[] }[] = [];
  const server = createServer((req, res) => {
    let body = '';
    req.on('data', (d) => (body += d));
    req.on('end', () => {
      requests.push(JSON.parse(body));
      res.end(JSON.stringify({ message: replies.shift() }));
    });
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const { port } = server.address() as AddressInfo;
  try {
    const out = await ask(ollama('fake', `http://127.0.0.1:${port}`), 'Monday classes?');
    assert.equal(out.answer, 'Monday has Spin and Yoga.');
    assert.equal(out.toolCalls[0].name, 'get_class_schedule');
    assert.match(requests[1].messages.at(-1)!.content, /Spin/);
  } finally {
    server.close();
  }
});
