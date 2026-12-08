import React, { useState, useEffect } from 'react';
import { api } from '../api';

export default function RolesPage() {
  const [roles, setRoles] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [name, setName] = useState('');
  const [persona, setPersona] = useState('');

  useEffect(() => {
    loadRoles();
  }, []);

  async function loadRoles() {
    try {
      const data = await api.roles.list();
      setRoles(data);
    } catch (err) {
      console.error('Failed to load roles:', err);
    }
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);

    try {
      await api.roles.create({ name, persona });
      setName('');
      setPersona('');
      await loadRoles();
    } catch (err) {
      alert('Failed to create role: ' + err);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <div className="page-header">
        <h2>Roles</h2>
        <p>Define personas for your bots</p>
      </div>

      <div className="card">
        <h3>Create New Role</h3>
        <form onSubmit={handleCreate}>
          <div className="form-group">
            <label>Role Name</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Code Reviewer"
              required
            />
          </div>
          <div className="form-group">
            <label>Persona</label>
            <textarea
              value={persona}
              onChange={(e) => setPersona(e.target.value)}
              placeholder="Describe the role's behavior and characteristics..."
              required
            />
          </div>
          <button type="submit" className="btn btn-primary" disabled={loading}>
            {loading ? 'Creating...' : 'Create Role'}
          </button>
        </form>
      </div>

      <div className="card">
        <h3>All Roles</h3>
        {roles.length === 0 ? (
          <p>No roles yet. Create one above!</p>
        ) : (
          roles.map((role) => (
            <div key={role.id} className="list-item">
              <div>
                <strong>{role.name}</strong>
                <p style={{ color: '#7f8c8d', marginTop: '0.5rem' }}>{role.persona}</p>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
