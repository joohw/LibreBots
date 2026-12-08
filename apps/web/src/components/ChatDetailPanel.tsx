import type { ReactNode } from 'react';
import { X } from 'lucide-react';
import { Dialog as DialogPrimitive } from 'radix-ui';
import { Button } from '@/components/ui/button';
import { DialogClose, DialogHeader, DialogOverlay, DialogPortal, DialogTitle } from '@/components/ui/dialog';
import { useI18n } from '@/i18n';

export function ChatDetailPanel({ avatar, title, children, profile = false }: {
  avatar: ReactNode;
  title: string;
  children: ReactNode;
  profile?: boolean;
}) {
  const { t } = useI18n();
  return (
    <DialogPortal>
      <DialogOverlay className="chat-detail-overlay" />
      <DialogPrimitive.Content aria-describedby={undefined} data-slot="sheet-content"
        className="chat-detail-panel fixed inset-y-0 right-0 z-50 flex w-full max-w-sm flex-col gap-4 overflow-y-auto border-l bg-background px-3 pt-4 pb-5 shadow-sm outline-none">
        <DialogHeader className={profile
          ? 'relative items-center gap-4 px-12 pt-8 pb-3 text-center'
          : 'min-h-10 flex-row items-start gap-3 text-left [&>.channel-avatar]:size-10 [&>.channel-avatar]:basis-10'}>
          {avatar}
          <DialogTitle className={profile ? 'w-full wrap-anywhere text-center text-lg' : 'min-w-0 flex-1 self-center wrap-anywhere'}>{title}</DialogTitle>
          <DialogClose asChild>
            <Button type="button" variant="outline" size="icon-lg"
              className={profile ? 'chat-profile-close absolute top-0 left-0 rounded-full' : 'rounded-full'} aria-label={t('common.close')}>
              <X />
            </Button>
          </DialogClose>
        </DialogHeader>
        {children}
      </DialogPrimitive.Content>
    </DialogPortal>
  );
}
