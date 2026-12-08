import { useI18n, translateError } from '@/i18n';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { BotAvatar, BotAvatarPicker } from '@/components/BotAvatar';
import { CreateBotForm } from '@/components/CreateBotForm';
import { useState, useEffect } from 'react';
import { api, type OnChannelCreated } from '../api';

export default function BotsPage({ onChannelCreated, onAvatarChanged, botRevision }: {
  onChannelCreated: OnChannelCreated;
  botRevision: number;
  onAvatarChanged: () => Promise<void>;
}) {
  const { t } = useI18n();
  const [bots, setBots] = useState<any[]>([]);
  const [editingAvatar, setEditingAvatar] = useState<string | null>(null);
  const [savingAvatar, setSavingAvatar] = useState(false);

  useEffect(() => {
    let active = true;
    api.bots.list()
      .then((data) => { if (active) setBots(data); })
      .catch((err) => console.error('Failed to load bots:', err));
    return () => { active = false; };
  }, [botRevision]);

  async function changeAvatar(botId: string, preset: number) {
    setSavingAvatar(true);
    try {
      const updated = await api.bots.updateAvatar(botId, preset);
      setBots((current) => current.map((bot) => bot.id === botId ? updated : bot));
      setEditingAvatar(null);
      await onAvatarChanged();
    } catch (err) {
      alert(translateError(t, 'bots.avatarError', err));
    } finally {
      setSavingAvatar(false);
    }
  }

  return (
    <div>
      <div className="page-header">
        <h2>{t('bots.title')}</h2>
        <p>{t('bots.description')}</p>
      </div>

      <Card className="settings-card">
        <h3>{t('bots.new')}</h3>
        <CreateBotForm onChannelCreated={onChannelCreated} />
      </Card>

      <Card className="settings-card">
        <h3>{t('bots.all')}</h3>
        {bots.length === 0 ? (
          <p>{t('bots.empty')}</p>
        ) : (
          bots.map((bot) => (
            <div key={bot.id} className="list-item">
              <div>
                <div className="bot-name"><BotAvatar id={bot.avatarId} botId={bot.id} /><strong>{bot.name}</strong></div>
                <p style={{ color: 'var(--muted-foreground)', marginTop: '0.5rem' }}>
                  {t('bots.runtime', { runtime: bot.runtimeType })}
                </p>
              </div>
              <div className="bot-actions">
                <Button variant="outline" aria-expanded={editingAvatar === bot.id} disabled={savingAvatar}
                  onClick={() => setEditingAvatar(editingAvatar === bot.id ? null : bot.id)}>
                  {t('common.avatar')}
                </Button>
              </div>
              {editingAvatar === bot.id && (
                <BotAvatarPicker value={bot.avatarId} onSelect={(preset) => changeAvatar(bot.id, preset)} disabled={savingAvatar} />
              )}
            </div>
          ))
        )}
      </Card>
    </div>
  );
}
