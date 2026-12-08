import { useI18n, translateError } from '@/i18n';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import React, { useId, useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { api, type Channel, type OnChannelCreated } from '../api';

export default function ChannelsPage({ channels, onChannelCreated, botRevision }: {
  channels: Channel[];
  onChannelCreated: OnChannelCreated;
  botRevision: number;
}) {
  const { t } = useI18n();
  const formId = useId();
  const [bots, setBots] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [name, setName] = useState('');
  const [includeUser, setIncludeUser] = useState(true);
  const [selectedChannel, setSelectedChannel] = useState('');
  const [selectedBot, setSelectedBot] = useState('');

  useEffect(() => {
    api.bots.list().then(setBots).catch((err) => console.error('Failed to load bots:', err));
  }, [botRevision]);

  async function handleCreateChannel(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);

    try {
      const channel = await api.channels.create({ name, includeUser });
      onChannelCreated(channel);
      setName('');
      setIncludeUser(true);
    } catch (err) {
      alert(translateError(t, 'channels.createError', err));
    } finally {
      setLoading(false);
    }
  }

  async function handleAddMember(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);

    try {
      const { channel } = await api.channels.addMember(selectedChannel, selectedBot);
      onChannelCreated(channel);
      setSelectedChannel('');
      setSelectedBot('');
      alert(t('channels.addSuccess'));
    } catch (err) {
      alert(translateError(t, 'channels.addError', err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <div className="page-header">
        <h2>{t('channels.title')}</h2>
        <p>{t('channels.description')}</p>
      </div>

      <Card className="settings-card">
        <h3>{t('channels.new')}</h3>
        <form onSubmit={handleCreateChannel}>
          <div className="form-group">
            <Label htmlFor={formId + '-ChannelName'}>{t('channels.name')}</Label>
            <Input id={formId + '-ChannelName'}
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t('channels.nameExample')}
              required
            />
          </div>
          <div className="mb-4 flex items-center gap-2">
            <input id={formId + '-IncludeUser'} type="checkbox" checked={includeUser}
              onChange={(event) => setIncludeUser(event.target.checked)} />
            <Label htmlFor={formId + '-IncludeUser'}>{t('channels.includeUser')}</Label>
          </div>
          <Button type="submit" disabled={loading}>
            {loading ? t('common.creating') : t('channels.create')}
          </Button>
        </form>
      </Card>

      <Card className="settings-card">
        <h3>{t('channels.addBot')}</h3>
        <form onSubmit={handleAddMember}>
          <div className="form-group">
            <Label htmlFor={formId + '-Channel'}>{t('channels.channel')}</Label>
            <NativeSelect id={formId + '-Channel'}
              value={selectedChannel}
              onChange={(e) => setSelectedChannel(e.target.value)}
              required
            >
              <NativeSelectOption value="">{t('channels.selectChannel')}</NativeSelectOption>
              {channels.filter((channel) => !channel.defaultBotId).map((channel) => (
                <NativeSelectOption key={channel.id} value={channel.id}>
                  {channel.name}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </div>
          <div className="form-group">
            <Label htmlFor={formId + '-Bot'}>{t('channels.bot')}</Label>
            <NativeSelect id={formId + '-Bot'}
              value={selectedBot}
              onChange={(e) => setSelectedBot(e.target.value)}
              required
            >
              <NativeSelectOption value="">{t('channels.selectBot')}</NativeSelectOption>
              {bots.map((bot) => (
                <NativeSelectOption key={bot.id} value={bot.id}>
                  {bot.name}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </div>
          <Button type="submit" disabled={loading}>
            {loading ? t('channels.adding') : t('channels.addBot')}
          </Button>
        </form>
      </Card>

      <Card className="settings-card">
        <h3>{t('channels.all')}</h3>
        {channels.length === 0 ? (
          <p>{t('channels.emptyCreate')}</p>
        ) : (
          channels.map((channel) => (
            <div key={channel.id} className="list-item">
              <div>
                <strong>{channel.name}</strong>
              </div>
              <Button asChild variant="outline">
                <Link to={`/channels/${channel.id}`}>{t('channels.openChat')}</Link>
              </Button>
            </div>
          ))
        )}
      </Card>
    </div>
  );
}
