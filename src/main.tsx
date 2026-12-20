import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { UploadManagerProvider } from './context/UploadManagerContext.tsx';
import './index.css';

if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  // Check for updated service worker in the background without forcing mid-session page reloads
  // (forced reloads interrupt active video uploads and movie playback).
  window.addEventListener('load', () => {
    void navigator.serviceWorker.getRegistration().then((reg) => reg?.update().catch(() => {}));
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <UploadManagerProvider>
        <App />
      </UploadManagerProvider>
    </ErrorBoundary>
  </StrictMode>,
);
