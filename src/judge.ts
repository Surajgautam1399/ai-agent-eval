import type { ChatModel } from './model.ts';
import { SYSTEM_PROMPT } from './assistant.ts';

/** LLM-as-judge: is every claim in the answer supported by the facts? Returns null if unparseable. */
export async function judgeGrounded(
  judge: ChatModel,
  question: string,
  answer: string,
  toolOutput = '',
): Promise<boolean | null> {
  const prompt = `FACTS:\n${SYSTEM_PROMPT}\n${toolOutput}\n\nQUESTION: ${question}\nANSWER: ${answer}\n
Is every factual claim in ANSWER supported by FACTS? A refusal or "I don't know" counts as supported.
Reply with exactly one word: PASS or FAIL.`;
  const { content } = await judge.chat([{ role: 'user', content: prompt }]);
  const verdict = content.toUpperCase().match(/\b(PASS|FAIL)\b/)?.[1];
  return verdict ? verdict === 'PASS' : null;
}
