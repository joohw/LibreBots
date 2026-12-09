import { useEffect, useId, useRef, useState } from 'react';
import { api, resolveModelBinding, type Bot, type ModelCatalog } from '@/api';
import { translateError, useI18n } from '@/i18n';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

export function AgentModelSettings({ botId }: { botId: string }) {
  const { t } = useI18n();
  const id = useId();
  const [settings, setSettings] = useState<{ bot: Bot } & ModelCatalog>();
  const [error, setError] = useState<unknown>();
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const request = useRef(0);

  useEffect(() => {
    const version = ++request.current;
    setSettings(undefined);
    setError(undefined);
    setSaved(false);
    setSaving(false);
    void Promise.all([api.bots.get(botId), api.modelBindings.catalog()]).then(([bot, catalog]) => {
      if (request.current === version) setSettings({ bot, ...catalog });
    }).catch((reason: unknown) => {
      if (request.current === version) setError(reason);
    });
    return () => { request.current++; };
  }, [botId, attempt]);

  async function changeModel(optionId: string) {
    const option = settings?.options.find((item) => item.id === optionId);
    if (!settings || !option || saving || (option.bindingId && settings.bot.modelBindingId === option.bindingId)) return;
    const version = request.current;
    setSaving(true);
    setSaved(false);
    setError(undefined);
    try {
      const modelBindingId = await resolveModelBinding(option);
      const bot = await api.bots.updateModel(botId, modelBindingId);
      if (request.current === version) {
        setSettings((current) => current && { ...current, bot,
          options: current.options.map((item) => item.id === optionId ? { ...item, bindingId: modelBindingId } : item) });
        setSaved(true);
      }
    } catch (reason) {
      if (request.current === version) setError(reason);
    } finally {
      if (request.current === version) setSaving(false);
    }
  }

  const supported = settings && ['codex', 'claude_code', 'opencode'].includes(settings.bot.runtimeType);
  const selected = settings?.bot.modelBindingId
    ? settings.options.find((option) => option.bindingId === settings.bot.modelBindingId) : undefined;
  const errorKey = (['bots.invalidModel', 'bots.modelNotFound', 'bots.modelUnsupported', 'setup.selectModel', 'setup.connectionFailed'] as const)
    .find((key) => error instanceof Error && error.message === key);

  return (
    <section className="space-y-2 px-2" aria-busy={saving}>
      <Label htmlFor={id} className="text-xs text-muted-foreground">{t('bots.model')}</Label>
      {settings ? supported ? <>
        <Select value={selected?.id ?? ''} onValueChange={(value) => void changeModel(value)}
          disabled={saving || settings.options.length === 0}>
          <SelectTrigger id={id} className="w-full">
            <SelectValue placeholder={t('bots.selectBinding')} />
          </SelectTrigger>
          <SelectContent position="popper">
            {settings.options.map((binding) => (
              <SelectItem key={binding.id} value={binding.id}>{binding.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        {selected && <p className="wrap-anywhere text-xs text-muted-foreground">{selected.magpieModelId}</p>}
        <p className="text-xs text-muted-foreground" role="status">
          {t(settings.options.length === 0 ? 'bots.noModels' : saving ? 'bots.modelSaving' : saved ? 'bots.modelSaved' : 'bots.modelHint')}
        </p>
        {settings.catalogUnavailable && <p className="text-xs text-muted-foreground" role="status">{t('models.catalogUnavailable')}</p>}
      </> : <p className="text-xs text-muted-foreground">{t('bots.modelUnsupported')}</p> : !error && (
        <p className="text-xs text-muted-foreground" role="status">{t('bots.modelLoading')}</p>
      )}
      {Boolean(error) && <div className="space-y-2">
        <p className="text-sm text-destructive" role="alert">{errorKey ? t(errorKey) : translateError(t, settings ? 'bots.modelSaveError' : 'bots.modelLoadError', error)}</p>
        {!settings && <Button type="button" variant="outline" size="sm" onClick={() => setAttempt((value) => value + 1)}>{t('bots.modelRetry')}</Button>}
      </div>}
    </section>
  );
}
