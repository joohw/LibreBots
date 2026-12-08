import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';

export default function ChannelsPage() {
  const [channels, setChannels] = useState<any[]>([]);
  const [bots, setBots] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [name, setName] = useState('');
  const [selectedChannel, setSelectedChannel] = useState('');
  const [selectedBot, setSelectedBot] = useState('');

  useEffect(() => {
    loadAll();
  }, []);

  async function loadAll() {
    try {
      const [channelsData, botsData] = await Promise.all([
        api.channels.list(),
        api.bots.list(),
      ]);
      setChannels(channelsData);
      setBots(botsData);
    } catch (err) {
      console.error('Failed to load data:', err);
    }
  }

  async function handleCreateChannel(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);

    try {
      await api.channels.create({ name });
      setName('');
      await loadAll();
    } catch (err) {
      alert('Failed to create channel: ' + err);
    } finally {
      setLoading(false);
    }
  }

  async function handleAddMember(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);

    try {
      await api.channels.addMember(selectedChannel, selectedBot);
      setSelectedChannel('');
      setSelectedBot('');
      alert('Bot added to channel successfully!');
    } catch (err) {
      alert('Failed to add bot to channel: ' + err);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <div className="page-header">
        <h2>Channels</h2>
        <p>Create channels and manage bot memberships</p>
      </div>

      <div className="card">
        <h3>Create New Channel</h3>
        <form onSubmit={handleCreateChannel}>
          <div className="form-group">
            <label>Channel Name</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., code-review"
              required
            />
          </div>
          <button type="submit" className="btn btn-primary" disabled={loading}>
            {loading ? 'Creating...' : 'Create Channel'}
          </button>
        </form>
      </div>

      <div className="card">
        <h3>Add Bot to Channel</h3>
        <form onSubmit={handleAddMember}>
          <div className="form-group">
            <label>Channel</label>
            <select
              value={selectedChannel}
              onChange={(e) => setSelectedChannel(e.target.value)}
              required
            >
              <option value="">Select a channel...</option>
              {channels.map((channel) => (
                <option key={channel.id} value={channel.id}>
                  {channel.name}
                </option>
              ))}
            </select>
          </div>
          <div className="form-group">
            <label>Bot</label>
            <select
              value={selectedBot}
              onChange={(e) => setSelectedBot(e.target.value)}
              required
            >
              <option value="">Select a bot...</option>
              {bots.map((bot) => (
                <option key={bot.id} value={bot.id}>
                  {bot.name}
                </option>
              ))}
            </select>
          </div>
          <button type="submit" className="btn btn-primary" disabled={loading}>
            {loading ? 'Adding...' : 'Add Bot to Channel'}
          </button>
        </form>
      </div>

      <div className="card">
        <h3>All Channels</h3>
        {channels.length === 0 ? (
          <p>No channels yet. Create one above!</p>
        ) : (
          channels.map((channel) => (
            <div key={channel.id} className="list-item">
              <div>
                <strong>{channel.name}</strong>
              </div>
              <Link to={`/channels/${channel.id}`} className="btn btn-primary">
                Open Chat
              </Link>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
