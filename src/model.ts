export type ToolCall = { name: string; args: Record<string, unknown> };
export type ToolSpec = { type: 'function'; function: { name: string; description: string; parameters: object } };
export type Message = {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string;
  tool_name?: string;
  tool_calls?: { function: { name: string; arguments: Record<string, unknown> } }[];
};
export type Reply = { content: string; toolCalls: ToolCall[]; raw: Message };
export interface ChatModel {
  name: string;
  chat(messages: Message[], tools?: ToolSpec[]): Promise<Reply>;
}

/** Client for a local Ollama server (https://ollama.com). */
export function ollama(name: string, host = process.env.OLLAMA_HOST ?? 'http://127.0.0.1:11434'): ChatModel {
  return {
    name,
    async chat(messages, tools) {
      const res = await fetch(`${host}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: name, messages, tools, stream: false, options: { temperature: 0 } }),
        signal: AbortSignal.timeout(300_000),
      });
      if (!res.ok) throw new Error(`Ollama ${res.status}: ${await res.text()}`);
      const { message } = (await res.json()) as { message: Message };
      const toolCalls = (message.tool_calls ?? []).map((t) => ({ name: t.function.name, args: t.function.arguments }));
      return { content: message.content ?? '', toolCalls, raw: message };
    },
  };
}
