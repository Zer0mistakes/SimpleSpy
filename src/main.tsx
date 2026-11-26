import React from 'react';
import ReactDOM from 'react-dom/client';
import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/500.css';
import '@fontsource/jetbrains-mono/700.css';
import 'leaflet/dist/leaflet.css';
import App from './App';
import { InstallerApp } from './installer/InstallerApp';
import './index.css';

const isInstaller = window.location.hash === '#installer';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>{isInstaller ? <InstallerApp /> : <App />}</React.StrictMode>
);
