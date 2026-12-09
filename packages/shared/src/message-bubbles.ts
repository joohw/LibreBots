type Attachment = { id: string; name: string; mediaType: string };
type Part = { type: 'text'; text: string } | { type: 'mention'; id: string } | { type: 'attachment'; index: number };
export type MessageBubble<T extends Attachment> = { type: 'text'; text: string } | { type: 'file'; file: T };

export function splitMessageBubbles<T extends Attachment>(message: { content: string; attachments?: T[]; parts?: Part[] }, mentions: Record<string, string>, unknownBot: string): MessageBubble<T>[] {
  const bubbles: MessageBubble<T>[] = [];
  let text = '';
  const attached = new Set<number>();
  function flushText() {
    if (text.trim()) bubbles.push({ type: 'text', text });
    text = '';
  }
  if (message.parts?.length) {
    for (const part of message.parts) {
      if (part.type === 'text') text += part.text;
      else if (part.type === 'mention') text += mentions[part.id.toLowerCase()] ? `@${part.id}` : `@${unknownBot}`;
      else {
        const file = message.attachments?.[part.index];
        if (!file || attached.has(part.index)) continue;
        flushText();
        bubbles.push({ type: 'file', file });
        attached.add(part.index);
      }
    }
  } else text = message.content;
  flushText();
  message.attachments?.forEach((file, index) => { if (!attached.has(index)) bubbles.push({ type: 'file', file }); });
  return bubbles;
}
