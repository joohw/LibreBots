import React, { useState, useEffect } from 'react';
import { api } from '../api';

export default function BotsPage() {
  const [bots, setBots] = useState<any[]>([]);
  const [roles, setRoles] = useState<any[]>([]);
  const [bindings, setBindings] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [name, setName] = useState('');
  const [roleId, setRoleId] = useState('');
  const [runtimeType, setRuntimeType] = useState('echo');
  const [modelBindingId, setModelBindingId] = useState('');

  useEffect(() => {
    loadAll();
  }, []);

  async function loadAll() {
    try {
      const [botsData, rolesData, bindingsData] = await Promise.all([
        api.bots.list(),
        api.roles.list(),
        api.modelBindings.list(),
      ]);
      setBots(botsData);
      setRoles(rolesData);
      setBindings(bindingsData);
    } catch (err) {
      console.error('Failed to load data:', err);
    }
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);

    try {
      await api.bots.create({
        name,
        roleId,
        runtimeType,
        modelBindingId: modelBindingId || undefined,
      });
      setName('');
      await loadAll();
    } catch (err) {
      alert('Failed to create bot: ' + err);
    } finally {
      setLoading(false);
    }
  }

  async function handleStart(botId: string) {
    try {
      await api.bots.start(botId);
      await loadAll();
    } catch (err) {
      alert('Failed to start bot: ' + err);
    }
  }

  async function handleStop(botId: string) {
    try {
      await api.bots.stop(botId);
      await loadAll();
    } catch (err) {
      alert('Failed to stop bot: ' + err);
    }
  }

  async function checkHealth(botId: string) {
    try {
      const health = await api.bots.health(botId);
      alert(JSON.stringify(health, null, 2));
    } catch (err) {
      alert('Failed to check health: ' + err);
    }
  }

  return (
    <div>
      <div className="page-header">
        <h2>Bots</h2>
        <p>Create and manage bot instances</p>
      </div>

      <div className="card">
        <h3>Create New Bot</h3>
        <form onSubmit={handleCreate}>
          <div className="form-group">
            <label>Bot Name</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., CodeBot-1"
              required
            />
          </div>
          <div className="form-group">
            <label>Role</label>
            <select value={roleId} onChange={(e) => setRoleId(e.target.value)} required>
              <option value="">Select a role...</option>
              {roles.map((role) => (
                <option key={role.id} value={role.id}>
                  {role.name}
                </option>
              ))}
            </select>
          </div>
          <div className="form-group">
            <label>Runtime Type</label>
            <select value={runtimeType} onChange={(e) => setRuntimeType(e.target.value)} required>
              <option value="echo">Echo (Simple test bot)</option>
              <option value="opencode">OpenCode</option>
            </select>
          </div>
          {runtimeType === 'opencode' && (
            <div className="form-group">
              <label>Model Binding (Optional for OpenCode)</label>
              <select value={modelBindingId} onChange={(e) => setModelBindingId(e.target.value)}>
                <option value="">None (will degrade)</option>
                {bindings.map((binding) => (
                  <option key={binding.id} value={binding.id}>
                    {binding.name}
                  </option>
                ))}
              </select>
            </div>
          )}
          <button type="submit" className="btn btn-primary" disabled={loading}>
            {loading ? 'Creating...' : 'Create Bot'}
          </button>
        </form>
      </div>

      <div className="card">
        <h3>All Bots</h3>
        {bots.length === 0 ? (
          <p>No bots yet. Create one above!</p>
        ) : (
          bots.map((bot) => (
            <div key={bot.id} className="list-item">
              <div>
                <strong>{bot.name}</strong>
                <p style={{ color: '#7f8c8d', marginTop: '0.5rem' }}>
                  Runtime: {bot.runtimeType} | 
                  <span className={`status-badge status-${bot.status}`} style={{ marginLeft: '0.5rem' }}>
                    {bot.status}
                  </span>
                </p>
              </div>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                {bot.status === 'stopped' || bot.status === 'error' ? (
                  <button className="btn btn-success" onClick={() => handleStart(bot.id)}>
                    Start
                  </button>
                ) : (
                  <button className="btn btn-danger" onClick={() => handleStop(bot.id)}>
                    Stop
                  </button>
                )}
                <button className="btn btn-secondary" onClick={() => checkHealth(bot.id)}>
                  Health
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
