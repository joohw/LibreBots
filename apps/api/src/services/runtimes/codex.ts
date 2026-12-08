import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { ModelBinding } from '@multi-agent/shared';
import { trustedMagpieGateway } from './magpie';

interface ToolCall {
  id: string;
  type: 'function';
  function: { name: string; arguments: string };
}

interface ChatMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content?: string | null;
  tool_calls?: ToolCall[];
  tool_call_id?: string;
}

export async function generateCodexReply(
  binding: ModelBinding,
  gatewayKey: string,
  persona: string,
  prompt: string,
  mcpUrl: string
): Promise<string> {
  const url = `${trustedMagpieGateway(binding.magpieGatewayUrl)}/v1/chat/completions`;
  const client = new Client({ name: 'librebots-codex', version: '1.0.0' });
  const transport = new StreamableHTTPClientTransport(new URL(mcpUrl));
  try {
    await client.connect(transport);
    const { tools } = await client.listTools();
    const messages: ChatMessage[] = [
      { role: 'system', content: persona },
      { role: 'user', content: prompt }
    ];
    const signal = AbortSignal.timeout(90_000);
    for (let round = 0; round <= 4; round++) {
      const response = await fetch(url, {
        method: 'POST',
        redirect: 'error',
        signal,
        headers: { Authorization: `Bearer ${gatewayKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: binding.magpieModelId,
          messages,
          tools: tools.map((tool) => ({
            type: 'function',
            function: { name: tool.name, description: tool.description, parameters: tool.inputSchema }
          })),
          tool_choice: round === 4 ? 'none' : 'auto'
        })
      });
      if (!response.ok) throw new Error(`Magpie returned HTTP ${response.status}`);
      const result = await response.json() as { choices?: { message?: ChatMessage }[] };
      const message = result.choices?.[0]?.message;
      if (message?.tool_calls?.length && round < 4) {
        if (message.tool_calls.length > 8) throw new Error('Too many channel tool calls in one response');
        messages.push({ role: 'assistant', content: message.content, tool_calls: message.tool_calls });
        for (const call of message.tool_calls) {
          let output: unknown;
          try {
            output = await client.callTool({
              name: call.function.name,
              arguments: JSON.parse(call.function.arguments)
            }, undefined, { signal });
          } catch {
            output = { isError: true, error: 'Invalid or unsuccessful channel tool call' };
          }
          messages.push({ role: 'tool', tool_call_id: call.id, content: JSON.stringify(output) });
        }
        continue;
      }
      if (typeof message?.content === 'string' && message.content.trim()) return message.content.trim();
      throw new Error('Magpie returned an empty Codex reply');
    }
    throw new Error('Codex exceeded the channel tool call limit');
  } finally {
    await transport.close();
  }
}
