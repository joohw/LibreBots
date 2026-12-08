import { useI18n, languages } from '@/i18n';
import { useState, type ReactNode } from 'react';
import { ChevronLeft, Clock, Hash, Settings, SlidersHorizontal, Languages, Palette } from 'lucide-react';
import { Dialog as DialogPrimitive, Tabs } from 'radix-ui';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select';
import { Button } from './ui/button';
import { Dialog, DialogClose, DialogPortal, DialogTitle, DialogTrigger } from './ui/dialog';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from './ui/tooltip';
import { setThemeColor, setThemeMode, themeColors, themeModes } from '@/lib/appearance';

const sections = [
  { id: 'channels', label: 'channels.title', icon: Hash },
  { id: 'scheduled', label: 'schedule.title', icon: Clock },
  { id: 'models', label: 'models.title', icon: SlidersHorizontal },
  { id: 'language', label: 'settings.language', icon: Languages },
  { id: 'appearance', label: 'settings.appearance', icon: Palette },
] as const;

function AppearanceSettings() {
  const { t } = useI18n();
  const [mode, setMode] = useState(document.documentElement.dataset.theme ?? 'dark');
  const [color, setColor] = useState(document.documentElement.dataset.themeColor ?? 'neutral');

  return (
    <div>
      <div className="page-header"><h2>{t('settings.appearance')}</h2></div>
      <div className="form-group">
        <label id="appearance-mode-label">{t('settings.themeMode')}</label>
        <Select value={mode} onValueChange={(value) => { setThemeMode(value); setMode(value); }}>
          <SelectTrigger aria-labelledby="appearance-mode-label" className="w-full max-w-xs"><SelectValue /></SelectTrigger>
          <SelectContent position="popper">
            {themeModes.map((value) => <SelectItem key={value} value={value}>{t(`settings.theme.${value}`)}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      <div className="form-group">
        <label id="appearance-color-label">{t('settings.themeColor')}</label>
        <Select value={color} onValueChange={(value) => { setThemeColor(value); setColor(value); }}>
          <SelectTrigger aria-labelledby="appearance-color-label" className="w-full max-w-xs"><SelectValue /></SelectTrigger>
          <SelectContent position="popper">
            {themeColors.map((value) => <SelectItem key={value} value={value}>{t(`settings.color.${value}`)}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}

export function SettingsDialog({ panels }: {
  panels: Record<Exclude<(typeof sections)[number]['id'], 'language' | 'appearance'>, ReactNode>;
}) {
  const { locale, setLocale, t } = useI18n();
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger asChild>
            <DialogTrigger asChild>
              <Button type="button" variant="outline" size="icon" className="size-10 rounded-full" aria-label={t('settings.title')}>
                <Settings />
              </Button>
            </DialogTrigger>
          </TooltipTrigger>
          <TooltipContent>{t('settings.title')}</TooltipContent>
        </Tooltip>
      </TooltipProvider>
      <DialogPortal>
        <DialogPrimitive.Content aria-describedby={undefined} className="settings-dialog">
          <DialogTitle className="sr-only">{t('settings.title')}</DialogTitle>
          <Tabs.Root className="settings-dialog-body" defaultValue="models" orientation="vertical">
            <aside className="settings-sidebar">
              <DialogClose asChild>
                <button type="button" className="settings-sidebar-row settings-back-row">
                  <ChevronLeft aria-hidden="true" />
                  {t('settings.back')}
                </button>
              </DialogClose>
              <Tabs.List aria-label={t('settings.categories')} className="settings-dialog-nav">
                {sections.map(({ id, label, icon: Icon }) => (
                  <Tabs.Trigger key={id} value={id} className="settings-sidebar-row">
                    <Icon aria-hidden="true" />
                    {t(label)}
                  </Tabs.Trigger>
                ))}
              </Tabs.List>
            </aside>
            {sections.map(({ id }) => (
              <Tabs.Content key={id} value={id} className="settings-dialog-panel"
                onClickCapture={(event) => {
                  if (event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey
                    && event.target instanceof Element && event.target.closest('a[href^="/channels/"]')) setOpen(false);
                }}>
                {id === 'language' ? (
                  <div>
                    <div className="page-header"><h2>{t('settings.language')}</h2></div>
                    <div className="form-group">
                      <Select value={locale} onValueChange={(value) => {
                        const language = languages.find(({ locale }) => locale === value);
                        if (language) setLocale(language.locale);
                      }}>
                        <SelectTrigger aria-label={t('settings.language')} className="w-full max-w-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent position="popper">
                          {languages.map(({ locale, label }) => (
                            <SelectItem key={locale} value={locale} lang={locale}>{label}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                ) : id === 'appearance' ? <AppearanceSettings /> : panels[id]}
              </Tabs.Content>
            ))}
          </Tabs.Root>
        </DialogPrimitive.Content>
      </DialogPortal>
    </Dialog>
  );
}
