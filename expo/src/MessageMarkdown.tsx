import { memo, useMemo, type ReactNode } from 'react';
import { Alert, Linking, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkGfm from 'remark-gfm';
import type { Colors } from './theme';
import { useLabels } from './labels';

type Node = { type: string; value?: string; url?: string; alt?: string; depth?: number; ordered?: boolean; start?: number; checked?: boolean; children?: Node[] };
const parser = unified().use(remarkParse).use(remarkGfm);
const mono = Platform.OS === 'ios' ? 'Menlo' : 'monospace';
export function safeMessageUrl(value: string): boolean {
  return /^(https?:\/\/|mailto:|tel:)/i.test(value);
}

export const MessageMarkdown = memo(function MessageMarkdown({ content, mentions, colors }: {
  content: string; mentions: Record<string, string>; colors: Colors;
}) {
  const labels = useLabels();
  const tree = useMemo(() => parser.parse(content) as Node, [content]);
  const definitions = new Map<string, string>();
  function collect(node: Node & { identifier?: string }) {
    if (node.type === 'definition' && node.identifier && node.url) definitions.set(node.identifier, node.url);
    node.children?.forEach(collect);
  }
  collect(tree);
  function link(url: string) {
    if (safeMessageUrl(url)) void Linking.openURL(url).catch(() => Alert.alert(labels.attachmentError));
  }
  function text(value: string): ReactNode {
    return value.split(/(@(?:everyone|[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})\b)/gi).map((part, index) => {
      const name = part.startsWith('@') ? mentions[part.slice(1).toLowerCase()] : undefined;
      return name ? <Text key={index} style={styles.mention}>@{name}</Text> : part;
    });
  }
  function inline(nodes: Node[] = []): ReactNode[] {
    return nodes.map((node: Node & { identifier?: string }, index) => {
      switch (node.type) {
        case 'text': return <Text key={index}>{text(node.value ?? '')}</Text>;
        case 'strong': return <Text key={index} style={styles.mention}>{inline(node.children)}</Text>;
        case 'emphasis': return <Text key={index} style={{ fontStyle: 'italic' }}>{inline(node.children)}</Text>;
        case 'delete': return <Text key={index} style={{ textDecorationLine: 'line-through' }}>{inline(node.children)}</Text>;
        case 'inlineCode': return <Text key={index} style={{ fontFamily: mono, backgroundColor: colors.selected }}>{node.value}</Text>;
        case 'break': return '\n';
        case 'image': return <Text key={index} accessibilityRole="link" onPress={() => link(node.url ?? '')} style={styles.link}>{node.alt || node.url}</Text>;
        case 'link':
        case 'linkReference': {
          const url = node.url ?? definitions.get(node.identifier ?? '') ?? '';
          return <Text key={index} accessibilityRole={safeMessageUrl(url) ? 'link' : undefined}
            onPress={safeMessageUrl(url) ? () => link(url) : undefined} style={styles.link}>{inline(node.children)}</Text>;
        }
        default: return node.children ? <Text key={index}>{inline(node.children)}</Text> : <Text key={index}>{node.value}</Text>;
      }
    });
  }
  function blocks(nodes: Node[] = []): ReactNode[] {
    return nodes.map((node, index) => {
      switch (node.type) {
        case 'definition': return null;
        case 'heading': return <Text key={index} accessibilityRole="header" selectable
          style={[styles.body, { color: colors.foreground, fontWeight: '700', fontSize: node.depth === 1 ? 21 : node.depth === 2 ? 19 : 17 }]}>{inline(node.children)}</Text>;
        case 'paragraph': return <Text key={index} selectable style={[styles.body, { color: colors.foreground }]}>{inline(node.children)}</Text>;
        case 'code': return <ScrollView key={index} horizontal style={[styles.code, { borderColor: colors.border, backgroundColor: colors.selected }]}>
          <Text selectable style={{ fontFamily: mono, color: colors.foreground, fontSize: 13, lineHeight: 20, padding: 10 }}>{node.value}</Text>
        </ScrollView>;
        case 'blockquote': return <View key={index} style={[styles.quote, { borderColor: colors.border }]}>{blocks(node.children)}</View>;
        case 'list': return <View key={index} style={styles.blocks}>{node.children?.map((item, position) => <View key={position} style={styles.listItem}>
          <Text style={[styles.body, { color: colors.muted }]}>{typeof item.checked === 'boolean' ? item.checked ? '☑' : '☐' : node.ordered ? `${(node.start ?? 1) + position}.` : '•'}</Text>
          <View style={[styles.blocks, { flex: 1, minWidth: 0 }]}>{blocks(item.children)}</View>
        </View>)}</View>;
        case 'table': return <ScrollView key={index} horizontal style={[styles.table, { borderColor: colors.border }]}><View>
          {node.children?.map((row, rowIndex) => <View key={rowIndex} style={{ flexDirection: 'row' }}>
            {row.children?.map((cell, cellIndex) => <View key={cellIndex} style={[styles.cell, { borderColor: colors.border, backgroundColor: rowIndex === 0 ? colors.selected : undefined }]}>
              <Text selectable style={[styles.body, { color: colors.foreground, fontWeight: rowIndex === 0 ? '600' : '400' }]}>{inline(cell.children)}</Text>
            </View>)}
          </View>)}
        </View></ScrollView>;
        case 'thematicBreak': return <View key={index} style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.border }} />;
        default: return node.children ? <View key={index} style={styles.blocks}>{blocks(node.children)}</View>
          : node.value ? <Text key={index} selectable style={[styles.body, { color: colors.foreground }]}>{node.value}</Text> : null;
      }
    });
  }
  return <View style={styles.blocks}>{blocks(tree.children)}</View>;
});

const styles = StyleSheet.create({
  blocks: { gap: 10 }, body: { fontSize: 15, lineHeight: 23 }, mention: { fontWeight: '700' },
  link: { textDecorationLine: 'underline' }, code: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 8 },
  quote: { borderLeftWidth: 3, paddingLeft: 10, gap: 8 }, listItem: { flexDirection: 'row', gap: 8, paddingLeft: 5 },
  table: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 8 }, cell: { width: 160, padding: 9, borderRightWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth },
});
