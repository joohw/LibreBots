import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronDown, Plus } from 'lucide-react';
import { api, type SetupStatus, type SetupConnections, type SetupSignIn, type SetupProvider } from '@/api';
import { useI18n, languages } from '@/i18n';
import type { TranslationKey } from '@/i18n/en';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { VendorIcon } from '@/components/VendorIcon';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import './SetupPage.css';

const setupErrors: Record<string, TranslationKey> = Object.fromEntries([
  'selectModel', 'missingKey', 'wrongGateway', 'authFailed', 'modelFailed', 'gatewayFailed',
  'managementUnavailable', 'connectionFailed', 'signInFailed', 'signInBusy', 'signInExpired',
  'callbackFailed', 'invalidProvider', 'alreadyComplete'
].map((key) => [`setup.${key}`, `setup.${key}`])) as Record<string, TranslationKey>;

type Props = {
  status: SetupStatus | null; checking: boolean; failed: boolean;
  onRetry: () => Promise<void>; onCompleted: () => void;
};
type Source = SetupSignIn['agent'] | 'api' | 'openrouter' | 'opencode-go' | 'volcengine';
const isKeySource = (source: Source) => ['api', 'openrouter', 'opencode-go', 'volcengine'].includes(source);
const keyLinks = {
  openrouter: 'https://openrouter.ai/keys',
  'opencode-go': 'https://opencode.ai/auth',
  volcengine: 'https://ark.volcengine.com/region:cn-beijing/apikey'
};
const defaults = {
  openai: { name: 'OpenAI', baseUrl: 'https://api.openai.com/v1' },
  responses: { name: 'OpenAI', baseUrl: 'https://api.openai.com/v1' },
  anthropic: { name: 'Anthropic', baseUrl: 'https://api.anthropic.com' },
  gemini: { name: 'Gemini', baseUrl: 'https://generativelanguage.googleapis.com/v1beta' }
};

export default function SetupPage({ status, checking, failed, onRetry, onCompleted }: Props) {
  const { t, locale, setLocale } = useI18n();
  const [adding, setAdding] = useState<Source | null>(null);
  const [connections, setConnections] = useState<SetupConnections | null>(null);
  const [provider, setProvider] = useState<SetupProvider>({ protocol: 'openai', ...defaults.openai, key: '' });
  const [flow, setFlow] = useState<SetupSignIn | null>(null);
  const [callback, setCallback] = useState('');
  const [busy, setBusy] = useState<'signin' | 'saving' | 'callback' | 'cancel' | 'verifying' | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<TranslationKey | null>(null);
  const version = useRef(0);
  const report = useCallback((cause: unknown) => setError(cause instanceof Error
    ? setupErrors[cause.message] ?? 'setup.connectionFailed' : 'setup.connectionFailed'), []);
  const refresh = useCallback(async () => {
    const current = ++version.current;
    setLoading(true);
    try {
      const state = await api.setup.connections();
      if (version.current !== current) return;
      setConnections(state);
      setError(null);
      return state;
    } catch (cause) { if (version.current === current) report(cause); }
    finally { if (version.current === current) setLoading(false); }
  }, [report]);
  useEffect(() => {
    if (status && !checking && !failed) void refresh();
    return () => { version.current++; };
  }, [status, checking, failed, refresh]);

  const models = connections?.models ?? [];
  const verificationModel = models.find((model) => model.id === status?.verificationModelId)
    ?? models.find((model) => status?.bindings.some((binding) => binding.magpieModelId === model.id))
    ?? models[0];

  useEffect(() => {
    if (!flow || ['done', 'failed', 'canceled'].includes(flow.state)) return;
    const id = flow.id;
    let active = true;
    let polling = false;
    async function poll() {
      if (polling) return;
      polling = true;
      try {
        const next = await api.setup.signInStatus(id);
        if (!active) return;
        setFlow(next);
        if (next.state === 'done') {
          setFlow(null); setCallback(''); setAdding(null);
          await refresh();
        } else if (next.state === 'failed') setError('setup.signInFailed');
      } catch (cause) {
        if (active) {
          report(cause);
          if (cause instanceof Error && cause.message === 'setup.signInExpired') setFlow(null);
        }
      } finally { polling = false; }
    }
    const interval = window.setInterval(poll, 2000);
    void poll();
    return () => { active = false; window.clearInterval(interval); };
  }, [flow?.id, flow?.state, refresh, report]);

  async function startSignIn(agent: SetupSignIn['agent']) {
    if (busy || flow) return;
    setBusy('signin'); setError(null);
    try { setFlow(await api.setup.signIn(agent)); }
    catch (cause) { report(cause); }
    finally { setBusy(null); }
  }
  function beginAdd(source: Source) {
    setAdding(source); setError(null); setCallback('');
    if (source === 'api') setProvider({ protocol: 'openai', ...defaults.openai, key: '' });
    else if (source === 'openrouter' || source === 'opencode-go' || source === 'volcengine') {
      setProvider({ preset: source, protocol: 'openai', baseUrl: '', key: '',
        name: sourceLabel(source) + (source === 'volcengine' ? ` · ${t('setup.volcengineApi')}` : ''),
        ...(source === 'volcengine' ? { region: 'api' as const } : {}) });
    } else void startSignIn(source);
  }
  async function closeAdd() {
    if (busy) return;
    setBusy('cancel');
    try {
      if (flow && !['failed', 'canceled'].includes(flow.state)) await api.setup.cancelSignIn(flow.id);
      setError(null);
    } catch (cause) { report(cause); }
    finally {
      setFlow(null); setCallback(''); setAdding(null); setBusy(null);
      setProvider((current) => ({ ...current, key: '' }));
    }
  }
  async function submitCallback() {
    if (!flow || !callback.trim() || busy) return;
    setBusy('callback'); setError(null);
    try { await api.setup.signInCallback(flow.id, callback.trim()); setCallback(''); }
    catch (cause) { report(cause); }
    finally { setBusy(null); }
  }
  async function saveProvider() {
    if (busy || !provider.name.trim() || !provider.key.trim() || (!provider.preset && !provider.baseUrl.trim())) return;
    setBusy('saving'); setError(null);
    try {
      await api.setup.addProvider({ ...provider, modelId: provider.modelId?.trim() || undefined });
      setProvider((current) => ({ ...current, key: '' }));
      setAdding(null);
      await refresh();
    } catch (cause) { report(cause); }
    finally { setBusy(null); }
  }
  async function complete() {
    if (busy || !verificationModel || adding) return;
    setBusy('verifying'); setError(null);
    try {
      const binding = await api.setup.bindModel(verificationModel.id);
      await api.setup.complete(binding.id);
      onCompleted();
    } catch (cause) { report(cause); }
    finally { setBusy(null); }
  }

  const blocked = Boolean(busy || loading || checking);
  const sourceLabel = (source: Source) => source === 'api' ? t('setup.customApi')
    : source === 'openrouter' ? 'OpenRouter'
      : source === 'opencode-go' ? 'OpenCode Go'
        : t(source === 'volcengine' ? 'setup.sourceVolcengine' : source === 'codex' ? 'setup.sourceCodex'
          : source === 'claude' ? 'setup.sourceClaude' : 'setup.sourceGemini');

  return <main className="setup-page">
    <div className="setup-heading">
      <h1>{t('setup.title')}</h1>
      <Select value={locale} onValueChange={(value) => setLocale(value as typeof locale)}>
        <SelectTrigger aria-label={t('setup.language')} size="sm"><SelectValue /></SelectTrigger>
        <SelectContent position="popper">
          {languages.map((language) => <SelectItem key={language.locale} value={language.locale} lang={language.locale}>{language.label}</SelectItem>)}
        </SelectContent>
      </Select>
    </div>
    <p className="setup-description">{t('setup.multipleDescription')}</p>
    <section aria-labelledby="setup-connections-title">
      <div className="setup-connections-heading">
        <h2 id="setup-connections-title">{t('setup.connections')}</h2>
        <DropdownMenu>
          <DropdownMenuTrigger asChild><Button type="button" variant="outline" size="sm" disabled={blocked || !connections}><Plus />{t('setup.addConnection')}</Button></DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {(['codex', 'claude', 'gemini', 'openrouter', 'opencode-go', 'volcengine', 'api'] as const).map((source) => <DropdownMenuItem key={source} onSelect={() => beginAdd(source)}>
              <VendorIcon vendor={source} />{sourceLabel(source)}
            </DropdownMenuItem>)}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <ul className="setup-connections">
        {connections?.connections.map((connection) => {
          const available = models.filter((model) => model.providerId === connection.id);
          return <Collapsible asChild key={connection.id}>
            <li>
              <div className="setup-connection-row">
                <VendorIcon vendor={connection.vendor || `${connection.id} ${connection.name}`} />
                <div className="setup-connection-info"><strong>{connection.name}</strong>
                  {connection.kind === 'api' ? <p>API Key</p> : connection.accounts.map((account) => <p key={account.user}>{account.user}{account.plan && <span>{account.plan}</span>}</p>)}
                </div>
                <CollapsibleTrigger asChild>
                  <Button type="button" variant="ghost" size="sm" className="setup-model-toggle h-7 px-1.5 text-xs font-normal has-[>svg]:px-1.5 hover:bg-accent/50"
                    aria-label={t('setup.connectionModels', { name: connection.name, count: String(available.length) })}>
                    {t('setup.modelCount', { count: String(available.length) })}<ChevronDown className="setup-model-chevron size-3.5" />
                  </Button>
                </CollapsibleTrigger>
              </div>
              <CollapsibleContent>
                <ul className="setup-connection-models">
                  {available.map((model) => <li key={model.id}><span>{model.name}</span><small>{model.id.slice(connection.id.length + 1)}</small></li>)}
                  {available.length === 0 && <li className="setup-hint">{t('setup.noConnectionModels')}</li>}
                </ul>
              </CollapsibleContent>
            </li>
          </Collapsible>;
        })}
      </ul>
      {!loading && connections?.connections.length === 0 && <p className="setup-hint">{t('setup.noConnections')}</p>}
      {(loading || checking) && <p className="setup-hint" role="status">{t('setup.loadingAccounts')}</p>}
    </section>
    <form onSubmit={(event) => { event.preventDefault(); void complete(); }} aria-busy={Boolean(busy || loading)}>
      {failed && <p className="setup-error" role="alert">{t('setup.serverHelp')}</p>}
      {error && !adding && <p className="setup-error" role="alert">{t(error)}</p>}
      <p className="setup-hint">{t('setup.automaticVerifyNote')}</p>
      <div className="setup-actions">
        <Button type="button" variant="outline" disabled={blocked || Boolean(adding)} onClick={() => { void (failed ? onRetry() : refresh()); }}>{t('setup.refreshAccounts')}</Button>
        <Button type="submit" disabled={blocked || Boolean(adding) || !verificationModel}>{t(busy === 'verifying' ? 'setup.verifying' : 'setup.complete')}</Button>
      </div>
    </form>

    <Dialog open={Boolean(adding)} onOpenChange={(open) => { if (!open) void closeAdd(); }}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto" showCloseButton={!busy}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><VendorIcon vendor={adding ?? 'api'} />{t('setup.addConnection')} · {adding && sourceLabel(adding)}</DialogTitle>
          <DialogDescription>{t(adding && isKeySource(adding) ? 'setup.apiKeyDescription' : 'setup.subscriptionDescription')}</DialogDescription>
        </DialogHeader>
        {adding && isKeySource(adding) ? <form onSubmit={(event) => { event.preventDefault(); void saveProvider(); }}>
          <fieldset className="setup-fields setup-add-fields" disabled={Boolean(busy)}>
            {!provider.preset && <><Label htmlFor="setup-protocol">{t('setup.protocol')}</Label>
            <Select value={provider.protocol} disabled={Boolean(busy)} onValueChange={(value) => {
              const protocol = value as SetupProvider['protocol'];
              setProvider((current) => ({ ...current, protocol, ...defaults[protocol] }));
            }}>
              <SelectTrigger id="setup-protocol" className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent position="popper">
                <SelectItem value="openai"><VendorIcon vendor="openai" />OpenAI Compatible</SelectItem><SelectItem value="responses"><VendorIcon vendor="openai" />OpenAI Responses</SelectItem>
                <SelectItem value="anthropic"><VendorIcon vendor="anthropic" />Anthropic</SelectItem><SelectItem value="gemini"><VendorIcon vendor="gemini" />Gemini</SelectItem>
              </SelectContent>
            </Select></>}
            {provider.preset === 'volcengine' && <>
              <Label htmlFor="setup-volcengine-plan">{t('setup.volcengineService')}</Label>
              <Select value={provider.region} disabled={Boolean(busy)} onValueChange={(value) => {
                const region = value as 'api' | 'coding' | 'agent';
                const label = t(region === 'api' ? 'setup.volcengineApi' : region === 'coding' ? 'setup.volcengineCoding' : 'setup.volcengineAgent');
                setProvider((current) => ({ ...current, region, name: `${t('setup.sourceVolcengine')} · ${label}`, modelId: '' }));
              }}>
                <SelectTrigger id="setup-volcengine-plan" className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent position="popper">
                  <SelectItem value="api">{t('setup.volcengineApi')}</SelectItem>
                  <SelectItem value="coding">{t('setup.volcengineCoding')}</SelectItem>
                  <SelectItem value="agent">{t('setup.volcengineAgent')}</SelectItem>
                </SelectContent>
              </Select>
            </>}
            <Label htmlFor="setup-provider-name">{t('common.name')}</Label>
            <Input id="setup-provider-name" maxLength={100} value={provider.name} required onChange={(event) => setProvider({ ...provider, name: event.target.value })} />
            {!provider.preset && <><Label htmlFor="setup-base-url">Base URL</Label>
              <Input id="setup-base-url" type="url" value={provider.baseUrl} required onChange={(event) => setProvider({ ...provider, baseUrl: event.target.value })} /></>}
            <Label htmlFor="setup-api-key">API Key</Label>
            <Input id="setup-api-key" type="password" autoComplete="new-password" value={provider.key} required onChange={(event) => setProvider({ ...provider, key: event.target.value })} />
            {provider.preset && <a href={keyLinks[provider.preset]} target="_blank" rel="noopener noreferrer" className="text-xs text-muted-foreground underline underline-offset-4">{t('setup.getApiKey')}</a>}
            <Label htmlFor="setup-api-model">{t('setup.optionalModel')}</Label>
            <Input id="setup-api-model" value={provider.modelId ?? ''} onChange={(event) => setProvider({ ...provider, modelId: event.target.value })} />
            <p className="setup-hint">{t(provider.preset === 'volcengine' ? 'setup.volcengineModelHint' : 'setup.optionalModelHint')}</p>
          </fieldset>
          {error && <p className="setup-error" role="alert">{t(error)}</p>}
          <DialogFooter className="mt-5">
            <Button type="button" variant="outline" disabled={Boolean(busy)} onClick={() => void closeAdd()}>{t('common.cancel')}</Button>
            <Button type="submit" disabled={Boolean(busy) || !provider.name.trim() || !provider.key.trim() || (!provider.preset && !provider.baseUrl.trim())}>{t(busy === 'saving' ? 'setup.savingProvider' : 'setup.addConnection')}</Button>
          </DialogFooter>
        </form> : <>
          <div className="setup-signin" aria-live="polite">
            {busy === 'signin' && <p role="status">{t('setup.startingSignIn')}</p>}
            {flow && <>
              <p>{t(flow.state === 'failed' ? 'setup.signInFailed' : flow.state === 'canceled' ? 'setup.signInCancelled' : 'setup.waitingSignIn')}</p>
              {flow.url && !['failed', 'canceled'].includes(flow.state) && <Button asChild variant="outline"><a href={flow.url} target="_blank" rel="noopener noreferrer">{t('setup.openAuthorization')}</a></Button>}
              {flow.code && <p>{t('setup.deviceCode')} <code>{flow.code}</code></p>}
              {(flow.pasteCallback || flow.pasteCode) && !['failed', 'canceled'].includes(flow.state) && <form className="setup-fields" onSubmit={(event) => { event.preventDefault(); void submitCallback(); }}>
                <Label htmlFor="setup-callback">{t(flow.pasteCode ? 'setup.authorizationCode' : 'setup.callbackUrl')}</Label>
                <Input id="setup-callback" value={callback} autoComplete="off" spellCheck={false} disabled={Boolean(busy)} onChange={(event) => setCallback(event.target.value)} />
                <p className="setup-hint">{t(flow.pasteCode ? 'setup.codeHelp' : 'setup.callbackHelp')}</p>
                <Button type="submit" variant="outline" disabled={Boolean(busy) || !callback.trim()}>{t('setup.submitAuthorization')}</Button>
              </form>}
            </>}
            {!flow && !busy && adding && <Button type="button" variant="outline" onClick={() => void startSignIn(adding as SetupSignIn['agent'])}>{t('setup.signIn')}</Button>}
            {error && <p className="setup-error" role="alert">{t(error)}</p>}
          </div>
          <DialogFooter><Button type="button" variant="outline" disabled={Boolean(busy)} onClick={() => void closeAdd()}>{t('common.cancel')}</Button></DialogFooter>
        </>}
      </DialogContent>
    </Dialog>
  </main>;
}
