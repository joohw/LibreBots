import { Node as TiptapNode, type Editor, type JSONContent } from '@tiptap/core';
import Document from '@tiptap/extension-document';
import HardBreak from '@tiptap/extension-hard-break';
import Paragraph from '@tiptap/extension-paragraph';
import Text from '@tiptap/extension-text';
import { UndoRedo } from '@tiptap/extensions';
import { EditorContent, useEditor } from '@tiptap/react';
import { ArrowUp, Paperclip, Users } from 'lucide-react';
import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { BotAvatar } from '@/components/BotAvatar';
import { useI18n, translateError } from '@/i18n';
import type { MessagePart } from '../api';

type Recipient = { id: string; name: string; avatarId?: number };
type Upload = { name: string; data: string };
type DraftFile = { file: File; preview?: string };

const Mention = TiptapNode.create({
  name: 'chatMention',
  inline: true,
  group: 'inline',
  atom: true,
  addAttributes: () => ({ id: { default: '' }, name: { default: '' } }),
  renderHTML: ({ node }) => ['span', { class: 'chat-mention', contenteditable: 'false' }, '@' + node.attrs.name],
  renderText: ({ node }) => '@' + node.attrs.name
});

const Attachment = TiptapNode.create({
  name: 'chatAttachment',
  inline: true,
  group: 'inline',
  atom: true,
  addAttributes: () => ({ key: { default: '' }, name: { default: '' }, preview: { default: undefined } }),
  renderHTML: ({ node }) => [
    'span', { class: 'chat-file-chip', contenteditable: 'false', title: node.attrs.name },
    ...(node.attrs.preview ? [['img', { src: node.attrs.preview, alt: '' }] as const] : []),
    ['span', {}, node.attrs.name]
  ],
  renderText: ({ node }) => node.attrs.name
});

function encodeFile(file: File): Promise<Upload> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve({ name: file.name, data: String(reader.result).split(',')[1] });
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

function readDraft(doc: JSONContent, files: Map<string, DraftFile>) {
  const parts: MessagePart[] = [];
  const pending: File[] = [];
  function appendText(value: string) {
    const last = parts[parts.length - 1];
    if (last?.type === 'text') last.text += value;
    else if (value) parts.push({ type: 'text', text: value });
  }
  doc.content?.forEach((paragraph, index) => {
    if (index) appendText('\n');
    for (const node of paragraph.content ?? []) {
      if (node.type === 'text') appendText(node.text ?? '');
      if (node.type === 'hardBreak') appendText('\n');
      if (node.type === 'chatMention') parts.push({ type: 'mention', id: node.attrs?.id });
      if (node.type === 'chatAttachment') {
        const entry = files.get(node.attrs?.key);
        if (entry) {
          parts.push({ type: 'attachment', index: pending.length });
          pending.push(entry.file);
        }
      }
    }
  });
  const content = parts.map((part) => part.type === 'text' ? part.text : part.type === 'mention' ? '@' + part.id : '').join('');
  return { content, parts, pending };
}

function getQuery(editor: Editor | null) {
  if (!editor || !editor.state.selection.empty) return null;
  const { $from } = editor.state.selection;
  const before = $from.parent.textBetween(0, $from.parentOffset, '\n', '\ufffc');
  const match = /(?<![a-z0-9._%+-])@([^\s@\ufffc]*)$/i.exec(before);
  if (!match) return null;
  return { text: match[1].toLowerCase(), from: $from.pos - match[1].length - 1, to: $from.pos };
}

export function ChatComposer({ members, placeholder, send }: {
  members: Recipient[];
  placeholder: string;
  send(content: string, attachments: Upload[], parts: MessagePart[]): Promise<unknown>;
}) {
  const { t } = useI18n();
  const picker = useRef<HTMLInputElement>(null);
  const files = useRef(new Map<string, DraftFile>());
  const editorRef = useRef<Editor | null>(null);
  const listId = useId();
  const [, refresh] = useState(0);
  const [active, setActive] = useState(0);
  const [focused, setFocused] = useState(false);
  const [dismissed, setDismissed] = useState<string>();
  const [sending, setSending] = useState(false);
  const sendingRef = useRef(false);
  const [error, setError] = useState('');

  function releaseFiles() {
    for (const { preview } of files.current.values()) if (preview) URL.revokeObjectURL(preview);
    files.current.clear();
  }

  useEffect(() => releaseFiles, []);

  function addFiles(incoming: File[], position?: number) {
    const current = editorRef.current;
    if (!current || sendingRef.current) return;
    setError('');
    const { pending } = readDraft(current.getJSON(), files.current);
    let size = pending.reduce((total, file) => total + file.size, 0);
    const nodes: JSONContent[] = [];
    for (const file of incoming) {
      if (!file.size || file.size > 6 * 1024 * 1024 || size + file.size > 12 * 1024 * 1024 || pending.length + nodes.length / 2 >= 6) {
        setError(t('chat.attachmentLimit'));
        continue;
      }
      const key = crypto.randomUUID();
      const preview = /^image\/(png|jpeg|gif|webp)$/.test(file.type) ? URL.createObjectURL(file) : undefined;
      files.current.set(key, { file, preview });
      size += file.size;
      nodes.push({ type: 'chatAttachment', attrs: { key, name: file.name, preview } }, { type: 'text', text: ' ' });
    }
    if (nodes.length) {
      const chain = current.chain().focus();
      if (position !== undefined) chain.setTextSelection(position);
      chain.insertContent(nodes).run();
    }
  }

  const editor = useEditor({
    extensions: [Document, Paragraph, Text, HardBreak, UndoRedo, Mention, Attachment],
    editorProps: {
      attributes: { class: 'composer-editor', role: 'textbox', 'aria-multiline': 'true' },
      handlePaste: (_view, event) => {
        const incoming = Array.from(event.clipboardData?.files ?? []);
        if (!incoming.length) return false;
        const text = event.clipboardData?.getData('text/plain');
        if (text) editorRef.current?.commands.insertContent({ type: 'text', text });
        addFiles(incoming);
        return true;
      },
      handleDrop: (view, event) => {
        const incoming = Array.from(event.dataTransfer?.files ?? []);
        if (!incoming.length) return false;
        const position = view.posAtCoords({ left: event.clientX, top: event.clientY })?.pos;
        addFiles(incoming, position);
        return true;
      }
    },
    onTransaction: () => refresh((revision) => revision + 1),
    onFocus: () => setFocused(true),
    onBlur: () => setFocused(false)
  });
  editorRef.current = editor;

  const query = getQuery(editor);
  const queryKey = query ? [query.from, query.to, query.text].join('/') : undefined;
  const available: Recipient[] = members.length > 1 ? [...members, { id: 'everyone', name: t('chat.everyone') }] : members;
  const choices = query ? available.filter(({ id, name }) => name.toLowerCase().includes(query.text) || id.includes(query.text)) : [];
  const menuOpen = Boolean(focused && query && members.length && queryKey !== dismissed);
  const highlighted = Math.min(active, choices.length - 1);
  useEffect(() => {
    setActive(0);
    setDismissed((previous) => previous === queryKey ? previous : undefined);
  }, [queryKey]);
  useEffect(() => {
    if (!editor) return;
    editor.view.dom.setAttribute('aria-label', t('chat.message'));
    editor.view.dom.setAttribute('data-placeholder', placeholder);
    editor.view.dom.setAttribute('aria-autocomplete', 'list');
    if (menuOpen && highlighted >= 0) {
      editor.view.dom.setAttribute('aria-controls', listId);
      editor.view.dom.setAttribute('aria-activedescendant', listId + '-' + highlighted);
    } else {
      editor.view.dom.removeAttribute('aria-controls');
      editor.view.dom.removeAttribute('aria-activedescendant');
    }
  }, [editor, t, placeholder, menuOpen, highlighted, listId]);

  function choose(bot: Recipient) {
    if (!query || !editor) return;
    editor.chain().focus().insertContentAt({ from: query.from, to: query.to }, [
      { type: 'chatMention', attrs: bot }, { type: 'text', text: ' ' }
    ]).run();
    setDismissed(undefined);
  }

  const draft = editor && readDraft(editor.getJSON(), files.current);
  const canSend = Boolean(draft && (draft.content.trim() || draft.pending.length));

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editor || !draft || !canSend || sendingRef.current) return;
    sendingRef.current = true;
    setSending(true);
    setError('');
    editor.setEditable(false);
    try {
      await send(draft.content, await Promise.all(draft.pending.map(encodeFile)), draft.parts);
      editor.commands.clearContent();
      releaseFiles();
    } catch (err) {
      setError(translateError(t, 'chat.sendError', err));
    } finally {
      sendingRef.current = false;
      editor.setEditable(true);
      setSending(false);
      editor.commands.focus();
    }
  }

  function handleKey(event: KeyboardEvent<HTMLFormElement>) {
    if (!editor?.view.dom.contains(event.target as Node) || event.nativeEvent.isComposing || event.keyCode === 229) return;
    if (menuOpen && event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      setDismissed(queryKey);
    } else if (menuOpen && choices.length && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
      event.preventDefault();
      event.stopPropagation();
      setActive((highlighted + choices.length + (event.key === 'ArrowDown' ? 1 : -1)) % choices.length);
    } else if (menuOpen && choices.length && (event.key === 'Tab' || (event.key === 'Enter' && !event.shiftKey))) {
      event.preventDefault();
      event.stopPropagation();
      choose(choices[highlighted]);
    } else if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      event.stopPropagation();
      event.currentTarget.requestSubmit();
    }
  }

  return (
    <form className="chat-input" onSubmit={submit} onKeyDownCapture={handleKey}>
      {menuOpen && (
        <div className="mention-popup" id={listId} role="listbox" aria-label={t('chat.mention')}>
          {!choices.length && <div className="mention-empty">{t('chat.noRecipients')}</div>}
          {choices.map((bot, index) => (
            <button key={bot.id} id={listId + '-' + index} type="button" role="option"
              tabIndex={-1} aria-selected={index === highlighted}
              onPointerMove={(event) => { if (event.pointerType === 'mouse') setActive(index); }}
              onMouseDown={(event) => event.preventDefault()} onClick={() => choose(bot)}>
              <span className="mention-option-avatar" aria-hidden="true">
                {bot.id === 'everyone' ? <Users size={15} /> : <BotAvatar id={bot.avatarId ?? 1} botId={bot.id} />}
              </span>
              <span className="mention-option-name">@{bot.name}</span>
            </button>
          ))}
        </div>
      )}
      <div className="composer-row" onDragOver={(event) => {
        if (event.dataTransfer.types.includes('Files')) event.preventDefault();
      }} onDrop={(event) => {
        if (!event.defaultPrevented && event.dataTransfer.files.length) {
          event.preventDefault();
          addFiles(Array.from(event.dataTransfer.files));
        }
      }}>
        <input type="file" ref={picker} hidden multiple onChange={(event) => {
          addFiles(Array.from(event.currentTarget.files ?? []));
          event.currentTarget.value = '';
        }} />
        <button type="button" className="composer-action composer-attach" disabled={sending}
          aria-label={t('chat.attachment')} title={t('chat.attachment')}
          onMouseDown={(event) => event.preventDefault()} onClick={() => picker.current?.click()}>
          <Paperclip size={16} strokeWidth={1.75} />
        </button>
        <EditorContent editor={editor} className="composer-content" />
        <button type="submit" className="composer-action composer-send" aria-label={t('chat.send')}
          disabled={sending || !canSend}><ArrowUp size={17} strokeWidth={2.1} /></button>
      </div>
      {error && <div className="composer-error" role="alert">{error}</div>}
    </form>
  );
}
