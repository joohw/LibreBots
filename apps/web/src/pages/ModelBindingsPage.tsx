import React, { useState, useEffect } from 'react';
import { api } from '../api';

export default function ModelBindingsPage() {
  const [bindings, setBindings] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [name, setName] = useState('');
  const [modelId, setModelId] = useState('');
  const [gatewayUrl, setGatewayUrl] = useState('http://magpie:3425');

  useEffect(() => {
    loadBindings();
  }, []);

  async function loadBindings() {
    try {
      const data = await api.modelBindings.list();
      setBindings(data);
    } catch (err) {
      console.error('Failed to load model bindings:', err);
    }
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);

    try {
      await api.modelBindings.create({
        name,
        magpieModelId: modelId,
        magpieGatewayUrl: gatewayUrl,
      });
      setName('');
      setModelId('');
      await loadBindings();
    } catch (err) {
      alert('Failed to create model binding: ' + err);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <div className="page-header">
        <h2>Model Bindings</h2>
        <p>Connect bots to Magpie gateway models</p>
      </div>

      <div className="card" style={{ backgroundColor: '#fff3cd', borderLeft: '4px solid #ffc107' }}>
        <h4>Setup Instructions</h4>
        <ol style={{ marginLeft: '1.5rem', marginTop: '0.5rem' }}>
          <li>Open Magpie web UI at <code>http://localhost:3430</code></li>
          <li>Add your API providers (OpenAI, Anthropic, etc.)</li>
          <li>Create a gateway key in Magpie</li>
          <li>Set <code>MAGPIE_GATEWAY_KEY</code> environment variable in docker-compose.yml</li>
          <li>Note your model IDs and create bindings below</li>
        </ol>
      </div>

      <div className="card">
        <h3>Create Model Binding</h3>
        <form onSubmit={handleCreate}>
          <div className="form-group">
            <label>Binding Name</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., GPT-4 via Magpie"
              required
            />
          </div>
          <div className="form-group">
            <label>Magpie Model ID</label>
            <input
              type="text"
              value={modelId}
              onChange={(e) => setModelId(e.target.value)}
              placeholder="e.g., gpt-4-turbo"
              required
            />
          </div>
          <div className="form-group">
            <label>Magpie Gateway URL</label>
            <input
              type="url"
              value={gatewayUrl}
              onChange={(e) => setGatewayUrl(e.target.value)}
              required
            />
          </div>
          <button type="submit" className="btn btn-primary" disabled={loading}>
            {loading ? 'Creating...' : 'Create Binding'}
          </button>
        </form>
      </div>

      <div className="card">
        <h3>All Model Bindings</h3>
        {bindings.length === 0 ? (
          <p>No model bindings yet. Create one above after configuring Magpie!</p>
        ) : (
          bindings.map((binding) => (
            <div key={binding.id} className="list-item">
              <div>
                <strong>{binding.name}</strong>
                <p style={{ color: '#7f8c8d', marginTop: '0.5rem' }}>
                  Model: {binding.magpieModelId} | Gateway: {binding.magpieGatewayUrl}
                </p>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
