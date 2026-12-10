// Classic stylesheet first so that the Royal and Metro designs (loaded via App) build on it.
import './styles.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { DesignProvider } from './design';
import { StoreProvider } from './store';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <DesignProvider>
      <StoreProvider>
        <App />
      </StoreProvider>
    </DesignProvider>
  </StrictMode>,
);
