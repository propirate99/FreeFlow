import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';

// Restore SPA path if redirected from static 404.html fallback or legacy #/... hash routes
try {
  const redirectTarget = sessionStorage.getItem('ff_spa_redirect');
  if (redirectTarget) {
    sessionStorage.removeItem('ff_spa_redirect');
    window.history.replaceState(null, '', redirectTarget);
  } else if (window.location.hash.startsWith('#/')) {
    const hashRoute = window.location.hash.slice(1);
    const basePrefix = window.location.pathname.startsWith('/FreeFlow') ? '/FreeFlow' : '';
    const extraSearch = window.location.search.replace(/^\?/, '');
    const separator = extraSearch ? (hashRoute.includes('?') ? '&' : '?') : '';
    window.history.replaceState(null, '', `${basePrefix}${hashRoute}${separator}${extraSearch}`);
  }
} catch {
  // Ignore sessionStorage restrictions
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
