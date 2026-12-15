import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './styles.css';

// The static AI/no-JavaScript guide is already hidden by CSS before first paint;
// mark it hidden as well once the editor boots. It stays in the DOM for clients
// that inspect HTML text instead of painting.
const guide = document.getElementById('ai-guide');
if (guide) guide.hidden = true;

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
