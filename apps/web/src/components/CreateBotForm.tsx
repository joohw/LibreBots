import { useI18n, translateError } from '@/i18n';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { BotAvatar, BotAvatarPicker } from '@/components/BotAvatar';
import codexIcon from '@/assets/runtime-icons/codex.svg';
import claudeCodeIcon from '@/assets/runtime-icons/claude-code.svg';
import openCodeIcon from '@/assets/runtime-icons/opencode.svg';
import { useEffect, useId, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { api, resolveModelBinding, type ModelOption, type OnChannelCreated } from '../api';

const runtimeOptions = [
  { value: 'codex', name: 'Codex', icon: codexIcon },
  { value: 'claude_code', name: 'Claude Code', icon: claudeCodeIcon },
  { value: 'opencode', name: 'OpenCode', icon: openCodeIcon },
] as const;

export function CreateBotForm({ onChannelCreated, onCancel }: {
  onChannelCreated: OnChannelCreated;
  onCancel?: () => void;
}) {
  const { t, locale } = useI18n();
  const id = useId();
  const [bindings, setBindings] = useState<ModelOption[]>([]);
  const [catalogUnavailable, setCatalogUnavailable] = useState(false);
  const [loading, setLoading] = useState(false);
  const [name, setName] = useState('');
  const [runtimeType, setRuntimeType] = useState('codex');
  const [modelBindingId, setModelBindingId] = useState('');
  const [avatarId, setAvatarId] = useState(1);
  const [configuring, setConfiguring] = useState(false);
  const inDialog = Boolean(onCancel);
  const firstStep = inDialog && !configuring;
  const formRef = useRef<HTMLFormElement>(null);
  const [formHeight, setFormHeight] = useState<number>();

  useLayoutEffect(() => {
    const form = formRef.current;
    if (!inDialog || !form) return;
    const measure = () => setFormHeight(form.getBoundingClientRect().height);
    const observer = new ResizeObserver(measure);
    measure();
    observer.observe(form);
    return () => observer.disconnect();
  }, [inDialog]);

  useEffect(() => {
    api.modelBindings.catalog()
      .then((catalog) => { setBindings(catalog.options); setCatalogUnavailable(catalog.catalogUnavailable); })
      .catch((err) => console.error('Failed to load bot settings:', err));
  }, []);

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    if (firstStep) {
      setConfiguring(true);
      return;
    }
    if (!modelBindingId || loading) return;
    setLoading(true);

    try {
      const option = bindings.find((binding) => binding.id === modelBindingId);
      if (!option) throw new Error(t('bots.invalidModel'));
      const bindingId = await resolveModelBinding(option);
      const bot = await api.bots.create({
        name: name.trim(),
        runtimeType,
        modelBindingId: bindingId,
        avatarId,
      }, locale);
      onChannelCreated(bot.defaultChannel);
      setName('');
    } catch (err) {
      alert(translateError(t, 'bots.createError', err));
    } finally {
      setLoading(false);
    }
  }

  const avatarField = (
    <fieldset className="form-group avatar-field">
      <legend className={firstStep ? 'sr-only' : undefined}>{t('common.avatar')}</legend>
      {onCancel && <BotAvatar id={avatarId} className="mx-auto mb-4 size-24" />}
      <BotAvatarPicker value={avatarId} onSelect={setAvatarId} disabled={loading} allowRandom={Boolean(onCancel)} />
    </fieldset>
  );

  const form = (
    <form ref={formRef} onSubmit={handleCreate}>
      <div key={firstStep ? 'profile' : 'configuration'}
        className={firstStep ? 'create-bot-step create-bot-profile' : inDialog ? 'create-bot-step' : undefined}>
        {firstStep && avatarField}
        {(!onCancel || firstStep) && <div className="form-group">
          <Label htmlFor={id + '-BotName'} className={firstStep ? 'sr-only' : undefined}>{t('bots.name')}</Label>
          <Input id={id + '-BotName'}
            className={firstStep ? 'h-10 rounded-full px-4' : undefined}
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t('bots.nameExample')}
            required
          />
        </div>}
        {!firstStep && <>
          <fieldset className="form-group avatar-field">
            <legend>{t('bots.runtimeType')}</legend>
            <div className="grid grid-cols-3 gap-2">
              {runtimeOptions.map(({ value, name, icon }) => (
                <Label key={value} className="block min-w-0 cursor-pointer">
                  <input type="radio" className="peer sr-only" name={id + '-RuntimeType'} value={value}
                    checked={runtimeType === value} onChange={() => setRuntimeType(value)} required />
                  <span className="flex h-full flex-col items-center gap-1.5 rounded-lg border border-border px-1 py-2 text-center text-xs hover:bg-muted peer-checked:border-ring peer-checked:bg-muted peer-focus-visible:ring-2 peer-focus-visible:ring-ring">
                    <img src={icon} alt="" className="size-9 object-contain" />
                    {name}
                  </span>
                </Label>
              ))}
            </div>
          </fieldset>
          <div className="form-group">
            <Label htmlFor={id + '-ModelBinding'}>{t('models.binding')}</Label>
            <Select value={modelBindingId} onValueChange={setModelBindingId} required>
              <SelectTrigger id={id + '-ModelBinding'} className="w-full">
                <SelectValue placeholder={t('bots.selectBinding')} />
              </SelectTrigger>
              <SelectContent position="popper">
                {bindings.map((binding) => <SelectItem key={binding.id} value={binding.id}>{binding.name}</SelectItem>)}
              </SelectContent>
            </Select>
            {catalogUnavailable && <p className="mt-2 text-xs text-muted-foreground">{t('models.catalogUnavailable')}</p>}
          </div>
        </>}
        {!onCancel && avatarField}
      </div>
      <div className="flex justify-end gap-2">
        {firstStep && <Button type="button" variant="outline" onClick={onCancel}>{t('common.cancel')}</Button>}
        {configuring && <Button type="button" variant="outline" disabled={loading} onClick={() => setConfiguring(false)}>{t('common.back')}</Button>}
        <Button type="submit" disabled={loading || !name.trim() || (!firstStep && !modelBindingId)}>
          {firstStep ? t('common.next') : loading ? t('common.creating') : t('bots.create')}
        </Button>
      </div>
    </form>
  );

  return inDialog ? (
    <div className="create-bot-form-viewport" style={{ height: formHeight }}>{form}</div>
  ) : form;
}
