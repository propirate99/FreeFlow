import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';

// Restore SPA path if redirected from static 404.html fallback
try {
  const redirectTarget = sessionStorage.getItem('ff_spa_redirect');
  if (redirectTarget) {
    sessionStorage.removeItem('ff_spa_redirect');
    window.history.replaceState(null, '', redirectTarget);
  }
} catch {
  // Ignore sessionStorage restrictions
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
