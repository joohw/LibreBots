import { useI18n, translateError } from '@/i18n';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import React, { useId, useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { api, type ModelOption } from '../api';

export default function ModelBindingsPage() {
  const { t } = useI18n();
  const formId = useId();
  const [bindings, setBindings] = useState<ModelOption[]>([]);
  const [catalogUnavailable, setCatalogUnavailable] = useState(false);
  const [listStatus, setListStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<{ cause: unknown } | null>(null);
  const [name, setName] = useState('');
  const [modelId, setModelId] = useState('');

  useEffect(() => {
    loadBindings();
  }, []);

  async function loadBindings() {
    try {
      const data = await api.modelBindings.catalog();
      setBindings(data.options);
      setCatalogUnavailable(data.catalogUnavailable);
      setListStatus('ready');
    } catch {
      setListStatus('error');
    }
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (creating || !name.trim() || !modelId.trim()) return;
    setCreating(true);
    setCreateError(null);

    try {
      const binding = await api.modelBindings.create({
        name: name.trim(),
        magpieModelId: modelId.trim(),
      });
      setBindings((current) => [{ ...binding, id: `binding:${binding.id}`, bindingId: binding.id }, ...current]);
      setName('');
      setModelId('');
    } catch (err) {
      setCreateError({ cause: err });
    } finally {
      setCreating(false);
    }
  }

  return (
    <div>
      <div className="page-header">
        <h2>{t('models.title')}</h2>
        <p>{t('models.description')}</p>
        <Button asChild variant="outline" className="mt-3"><Link to="/setup">{t('setup.accountSettings')}</Link></Button>
      </div>

      <Card className="settings-card">
        <h3>{t('models.new')}</h3>
        <form onSubmit={handleCreate}>
          <div className="form-group">
            <Label htmlFor={formId + '-BindingName'}>{t('models.name')}</Label>
            <Input id={formId + '-BindingName'}
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t('models.nameExample')}
              maxLength={100}
              disabled={creating}
              required
            />
          </div>
          <div className="form-group">
            <Label htmlFor={formId + '-MagpieModelID'}>{t('models.id')}</Label>
            <Input id={formId + '-MagpieModelID'}
              type="text"
              value={modelId}
              onChange={(e) => setModelId(e.target.value)}
              placeholder={t('models.idExample')}
              aria-describedby={formId + '-ModelHint'}
              disabled={creating}
              required
            />
            <p id={formId + '-ModelHint'} className="text-sm text-muted-foreground">
              {t('models.hint')}
            </p>
          </div>
          {createError && <p role="alert" className="mb-3 text-sm text-destructive">{translateError(t, 'models.createError', createError.cause)}</p>}
          <Button type="submit" disabled={creating || !name.trim() || !modelId.trim()}>
            {creating ? t('common.creating') : t('models.create')}
          </Button>
        </form>
      </Card>

      <Card className="settings-card">
        <h3>{t('models.title')}</h3>
        {catalogUnavailable && <p role="status" className="mb-3 text-sm text-muted-foreground">{t('models.catalogUnavailable')}</p>}
        {listStatus === 'loading' && <p role="status">{t('models.loading')}</p>}
        {listStatus === 'error' && (
          <div>
            <p role="alert">{t('models.loadError')}</p>
            <Button type="button" variant="outline" onClick={() => {
              setListStatus('loading');
              void loadBindings();
            }}>{t('common.retry')}</Button>
          </div>
        )}
        {listStatus === 'ready' && bindings.length === 0 && <p>{t('models.empty')}</p>}
        {bindings.map((binding) => (
            <div key={binding.id} className="list-item">
              <div>
                <strong>{binding.name}</strong>
                <p style={{ color: 'var(--muted-foreground)', marginTop: '0.5rem' }}>
                  {binding.magpieModelId}
                </p>
              </div>
            </div>
          ))}
      </Card>
    </div>
  );
}
