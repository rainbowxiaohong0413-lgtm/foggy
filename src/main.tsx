import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles/tokens.css';
import './styles/global.css';

async function boot() {
  // 新版 PWA Service Worker 接管后自动刷新一次，避免 iPhone Safari 卡在旧缓存
  if ('serviceWorker' in navigator) {
    let reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (reloaded) return;
      reloaded = true;
      window.location.reload();
    });
  }
  if (import.meta.env.DEV) {
    const { seedDemoFromUrl } = await import('./demo');
    await seedDemoFromUrl();
  }
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}

void boot();
