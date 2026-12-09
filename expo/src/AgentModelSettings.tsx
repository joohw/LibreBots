import { useEffect, useState } from 'react';
import { ActivityIndicator, Text } from 'react-native';
import type { Api, Bot, ModelCatalog } from './api';
import { Choice, Feedback, FormCard, useAction } from './forms';
import { useTranslatedError, useTranslation } from './i18n';
import type { Colors } from './theme';

export function AgentModelSettings({ api, botId, colors }: { api: Api; botId: string; colors: Colors }) {
  const t = useTranslation();
  const errorText = useTranslatedError();
  const [settings, setSettings] = useState<{ bot: Bot } & ModelCatalog>();
  const [error, setError] = useState<unknown>();
  const [attempt, setAttempt] = useState(0);
  const [saved, setSaved] = useState(false);
  const action = useAction();
  useEffect(() => {
    const controller = new AbortController();
    setSettings(undefined); setError(undefined); setSaved(false);
    void Promise.all([api.bot(botId, controller.signal), api.catalog(controller.signal)]).then(([bot, catalog]) => {
      if (!controller.signal.aborted) setSettings({ bot, ...catalog });
    }).catch((cause) => { if (!controller.signal.aborted) setError(cause); });
    return () => controller.abort();
  }, [api, botId, attempt]);
  const supported = settings && ['codex', 'claude_code', 'opencode'].includes(settings.bot.runtimeType ?? '');
  const selected = settings?.options.find((item) => item.bindingId && item.bindingId === settings.bot.modelBindingId);
  return <FormCard title={t('bots.model')} colors={colors}>
    {!settings && !error && <ActivityIndicator color={colors.primary} />}
    {Boolean(error) && <Feedback colors={colors} error message={errorText(error, 'bots.modelLoadError')} retry={() => setAttempt((value) => value + 1)} />}
    {settings && (supported ? <>
      <Choice label={t('bots.model')} colors={colors} value={selected?.id ?? ''} disabled={action.busy}
        options={settings.options.map((item) => ({ value: item.id, name: item.name }))}
        onChange={(id) => {
          if (id === selected?.id) return;
          setSaved(false);
          void action.run(async () => {
            const option = settings.options.find((item) => item.id === id);
            if (!option) throw new Error('bots.invalidModel');
            const bindingId = await api.resolveModel(option);
            const bot = await api.updateBotModel(botId, bindingId);
            setSettings({ ...settings, bot, options: settings.options.map((item) => item.id === id ? { ...item, bindingId } : item) });
            setSaved(true);
          });
        }} />
      {selected && <Text style={{ color: colors.muted }}>{selected.magpieModelId}</Text>}
      <Feedback colors={colors} message={t(!settings.options.length ? 'bots.noModels' : action.busy ? 'bots.modelSaving' : saved ? 'bots.modelSaved' : 'bots.modelHint')} />
      {settings.catalogUnavailable && <Feedback colors={colors} message={t('models.catalogUnavailable')} />}
    </> : <Feedback colors={colors} message={t('bots.modelUnsupported')} />)}
    {Boolean(action.error) && <Feedback colors={colors} error message={errorText(action.error, 'bots.modelSaveError')} />}
  </FormCard>;
}
