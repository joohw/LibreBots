import { memo, useMemo } from 'react';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

type MarkdownNode = { type: string; value?: string; url?: string; children?: MarkdownNode[] };

export const MessageMarkdown = memo(function MessageMarkdown({ children, mentions }: {
  children: string;
  mentions: Record<string, string>;
}) {
  const mentionPlugin = useMemo(() => function remarkMentions() {
    return (tree: MarkdownNode) => {
      function visit(node: MarkdownNode) {
        // Mentions inside links and code remain literal.
        if (['link', 'linkReference', 'code', 'inlineCode', 'html'].includes(node.type) || !node.children) return;
        node.children = node.children.flatMap((child): MarkdownNode[] => {
          if (child.type !== 'text' || !child.value) { visit(child); return [child]; }
          const result: MarkdownNode[] = [];
          let start = 0;
          for (const match of child.value.matchAll(/@(everyone|[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})\b/gi)) {
            const id = match[1].toLowerCase();
            if (!mentions[id]) continue;
            const index = match.index!;
            if (index > start) result.push({ type: 'text', value: child.value.slice(start, index) });
            result.push({ type: 'link', url: `#bot-mention-${id}`, children: [{ type: 'text', value: `@${mentions[id]}` }] });
            start = index + match[0].length;
          }
          if (!start) return [child];
          if (start < child.value.length) result.push({ type: 'text', value: child.value.slice(start) });
          return result;
        });
      }
      visit(tree);
    };
  }, [mentions]);

  return (
    <div className="message-markdown">
      <Markdown remarkPlugins={[remarkGfm, mentionPlugin]} components={{
        a: ({ href, children }) => href?.startsWith('#bot-mention-') && mentions[href.slice(13)]
          ? <span className="chat-mention">{children}</span>
          : <a href={href} target="_blank" rel="noopener noreferrer">{children}</a>,
        table: ({ children }) => <div className="message-table-scroll" tabIndex={0}><table>{children}</table></div>,
        img: ({ src, alt }) => <a href={src} target="_blank" rel="noopener noreferrer">{alt || src}</a>,
      }}>{children}</Markdown>
    </div>
  );
});
