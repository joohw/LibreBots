import { memo, useState } from 'react';
import { Dialog } from 'radix-ui';
import { Download, ImageOff, Paperclip, X } from 'lucide-react';
import { attachmentUrl, type ChatMessage } from '../api';
import { MessageMarkdown } from './MessageMarkdown';

import { splitMessageBubbles } from '../../../../packages/shared/src/message-bubbles';
export { splitMessageBubbles } from '../../../../packages/shared/src/message-bubbles';

type ImageLabels = { preview: string; download: string; close: string; unavailable: string };

function MessageImage({ src, name, labels, onLoad }: {
  src: string; name: string; labels: ImageLabels; onLoad?: () => void;
}) {
  const [failed, setFailed] = useState(false);
  const [dimensions, setDimensions] = useState<{ width: number; height: number }>();
  if (failed) return <a className="message-image-unavailable" href={src} target="_blank" rel="noopener noreferrer">
    <ImageOff size={24} /><span>{labels.unavailable}</span>
  </a>;
  return <Dialog.Root>
    <Dialog.Trigger asChild>
      <button type="button" className="message-image" aria-label={labels.preview}
        style={dimensions ? { width: `min(32rem, ${dimensions.width}px, calc(min(28rem, 60dvh) * ${dimensions.width / dimensions.height}))` } : undefined}>
        <img src={src} alt={labels.preview} loading="lazy" decoding="async" onLoad={(event) => {
          const image = event.currentTarget;
          if (image.naturalWidth && image.naturalHeight) setDimensions({ width: image.naturalWidth, height: image.naturalHeight });
          onLoad?.();
        }}
          onError={() => { setFailed(true); onLoad?.(); }} />
      </button>
    </Dialog.Trigger>
    <Dialog.Portal>
      <Dialog.Overlay className="message-image-overlay" />
      <Dialog.Content className="message-image-preview" aria-describedby={undefined}>
        <div className="message-image-toolbar">
          <Dialog.Title className="sr-only">{labels.preview}</Dialog.Title>
          <a href={`${src}?download=1`} download={name} aria-label={labels.download} title={labels.download}><Download size={20} /></a>
          <Dialog.Close aria-label={labels.close} title={labels.close}><X size={20} /></Dialog.Close>
        </div>
        <div className="message-image-stage"><img src={src} alt={labels.preview} /></div>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}

export const MessageBubbles = memo(function MessageBubbles({ message, channelId, mentions, unknownBot, labels, onImageLoad }: {
  message: ChatMessage; channelId: string; mentions: Record<string, string>; unknownBot: string;
  labels: ImageLabels; onImageLoad?: () => void;
}) {
  return <>{splitMessageBubbles(message, mentions, unknownBot).map((bubble, index) => {
    if (bubble.type === 'text') return <div className="message-content" key={`text-${index}`}>
      <MessageMarkdown mentions={mentions}>{bubble.text}</MessageMarkdown>
    </div>;
    const { file } = bubble;
    const url = attachmentUrl(channelId, file.id);
    return file.mediaType.startsWith('image/')
      ? <div className="message-content message-content-image" key={file.id}>
        <MessageImage src={url} name={file.name} labels={labels} onLoad={onImageLoad} />
      </div>
      : <div className="message-content" key={file.id}>
        <a className="message-download chat-file-chip" href={`${url}?download=1`} download={file.name}>
          <Paperclip size={14} /><span>{file.name}</span>
        </a>
      </div>;
  })}</>;
});
