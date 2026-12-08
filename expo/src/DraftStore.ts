import type { DocumentPickerAsset } from 'expo-document-picker';
import type { Bot } from './api';

const emptyDraft = {
  text: '',
  recipients: [] as Bot[],
  files: [] as DocumentPickerAsset[],
  sending: false,
};

export class ChannelDraft {
  private snapshot = emptyDraft;
  private listeners = new Set<() => void>();

  getSnapshot = () => this.snapshot;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };

  update(changes: Partial<typeof emptyDraft>) {
    this.snapshot = { ...this.snapshot, ...changes };
    this.listeners.forEach((listener) => listener());
  }

  clear() {
    this.update(emptyDraft);
  }
}

export class DraftStore {
  private channels = new Map<string, ChannelDraft>();

  forChannel(id: string) {
    let draft = this.channels.get(id);
    if (!draft) {
      draft = new ChannelDraft();
      this.channels.set(id, draft);
    }
    return draft;
  }
}
