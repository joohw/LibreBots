const openingMentions = /^(?:@(?:everyone|[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})(?=\s|$)\s*)+/i;

export function parseChannelMessage(content: string) {
  const trimmed = content.trimStart();
  const prefix = trimmed.match(openingMentions)?.[0] ?? '';
  const targets = [...new Set(prefix.toLowerCase().trim().split(/\s+/).filter(Boolean).map((tag) => tag.slice(1)))];
  return { targets, prompt: trimmed.slice(prefix.length).trim() };
}

export function selectChannelRecipients(members: string[], targets: string[], authorBotId?: string) {
  const eligible = members.filter((id) => id !== authorBotId);
  if (targets.includes('everyone')) return eligible;
  if (targets.length) return eligible.filter((id) => targets.includes(id));
  return authorBotId ? [] : eligible.slice(0, 1);
}
