import React from 'react';
import { Routes, Route, Link } from 'react-router-dom';
import './App.css';
import RolesPage from './pages/RolesPage';
import BotsPage from './pages/BotsPage';
import ChannelsPage from './pages/ChannelsPage';
import ChannelChatPage from './pages/ChannelChatPage';
import ModelBindingsPage from './pages/ModelBindingsPage';

function App() {
  return (
    <div className="app">
      <nav className="navbar">
        <div className="nav-brand">
          <h1>Multi-Agent Platform</h1>
        </div>
        <div className="nav-links">
          <Link to="/">Roles</Link>
          <Link to="/bots">Bots</Link>
          <Link to="/channels">Channels</Link>
          <Link to="/model-bindings">Model Bindings</Link>
        </div>
      </nav>
      
      <main className="main-content">
        <Routes>
          <Route path="/" element={<RolesPage />} />
          <Route path="/bots" element={<BotsPage />} />
          <Route path="/channels" element={<ChannelsPage />} />
          <Route path="/channels/:id" element={<ChannelChatPage />} />
          <Route path="/model-bindings" element={<ModelBindingsPage />} />
        </Routes>
      </main>
    </div>
  );
}

export default App;
