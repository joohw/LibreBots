import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { api } from '../api';

export default function ChannelChatPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [channel, setChannel] = useState<any>(null);
  const [messages, setMessages] = useState<any[]>([]);
  const [members, setMembers] = useState<string[]>([]);
  const [bots, setBots] = useState<any[]>([]);
  const [content, setContent] = useState('');
  const [selectedBot, setSelectedBot] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (id) {
      loadAll();
      const interval = setInterval(loadMessages, 3000);
      return () => clearInterval(interval);
    }
  }, [id]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  async function loadAll() {
    try {
      const [channelData, messagesData, membersData, botsData] = await Promise.all([
        api.channels.get(id!),
        api.channels.getMessages(id!),
        api.channels.getMembers(id!),
        api.bots.list(),
      ]);
      setChannel(channelData);
      setMessages(messagesData);
      setMembers(membersData);
      setBots(botsData);
      
      if (!selectedBot && membersData.length > 0) {
        setSelectedBot(membersData[0]);
      }
    } catch (err) {
      console.error('Failed to load channel:', err);
    }
  }

  async function loadMessages() {
    try {
      const messagesData = await api.channels.getMessages(id!);
      setMessages(messagesData);
    } catch (err) {
      console.error('Failed to load messages:', err);
    }
  }

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    if (!content.trim() || !selectedBot) return;

    try {
      await api.channels.postMessage(id!, selectedBot, content);
      setContent('');
      await loadMessages();
    } catch (err) {
      alert('Failed to send message: ' + err);
    }
  }

  function getBotName(botId: string) {
    const bot = bots.find((b) => b.id === botId);
    return bot ? bot.name : 'Unknown Bot';
  }

  const memberBots = bots.filter((bot) => members.includes(bot.id));

  return (
    <div>
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <h2>#{channel?.name || 'Loading...'}</h2>
          <p>{memberBots.length} member(s)</p>
        </div>
        <button className="btn btn-secondary" onClick={() => navigate('/channels')}>
          Back to Channels
        </button>
      </div>

      <div className="card" style={{ backgroundColor: '#e3f2fd', borderLeft: '4px solid #2196f3' }}>
        <h4>How to use @mentions</h4>
        <p>
          Use <code>@botId</code> to mention a bot. Only mentioned bots will receive the message.
          You can find bot IDs in the members list below or in the Bots page.
        </p>
      </div>

      <div className="card">
        <h4>Channel Members</h4>
        {memberBots.length === 0 ? (
          <p>No members in this channel. Add bots from the Channels page.</p>
        ) : (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
            {memberBots.map((bot) => (
              <div
                key={bot.id}
                style={{
                  padding: '0.5rem 1rem',
                  background: '#f0f0f0',
                  borderRadius: '4px',
                  fontSize: '0.9rem',
                }}
              >
                <strong>{bot.name}</strong>
                <br />
                <code style={{ fontSize: '0.75rem', color: '#666' }}>{bot.id}</code>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="chat-container">
        <div className="messages-list">
          {messages.length === 0 ? (
            <p style={{ textAlign: 'center', color: '#7f8c8d' }}>
              No messages yet. Start the conversation!
            </p>
          ) : (
            messages.map((msg) => (
              <div key={msg.id} className="message">
                <div className="message-author">{getBotName(msg.authorBotId)}</div>
                <div className="message-content">{msg.content}</div>
                <div className="message-time">
                  {new Date(msg.createdAt).toLocaleString()}
                  {msg.mentions.length > 0 && (
                    <span style={{ marginLeft: '1rem', color: '#3498db' }}>
                      Mentions: {msg.mentions.length}
                    </span>
                  )}
                </div>
              </div>
            ))
          )}
          <div ref={messagesEndRef} />
        </div>

        <div className="card">
          <form onSubmit={handleSend}>
            <div className="form-group">
              <label>Send as Bot</label>
              <select
                value={selectedBot}
                onChange={(e) => setSelectedBot(e.target.value)}
                required
              >
                <option value="">Select a bot...</option>
                {memberBots.map((bot) => (
                  <option key={bot.id} value={bot.id}>
                    {bot.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="chat-input">
              <input
                type="text"
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="Type a message... Use @botId to mention bots"
                required
              />
              <button type="submit" className="btn btn-primary">
                Send
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
