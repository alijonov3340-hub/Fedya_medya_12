import '@fontsource-variable/manrope';
import '@fontsource-variable/playfair-display';
import './styles.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App, { applyTheme } from './App';
import { initTelegram } from './lib/telegram';
import { checkAdmin, getState, loadCatalog, syncFromCloud } from './store';

initTelegram();
applyTheme(getState().theme);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

void loadCatalog();
void checkAdmin();
void syncFromCloud();
