import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles/tokens.css';
import './styles/global.css';

async function boot() {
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
