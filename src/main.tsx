// Zuerst das klassische Stylesheet, damit Royal- und Metro-Design (über App geladen) darauf aufsetzen.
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
