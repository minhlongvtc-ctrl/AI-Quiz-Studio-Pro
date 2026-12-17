import React from 'react';
import ReactDOM from 'react-dom/client';
import '@fontsource/ibm-plex-sans/400.css';
import '@fontsource/ibm-plex-sans/500.css';
import '@fontsource/ibm-plex-sans/600.css';
import '@fontsource/ibm-plex-sans/700.css';
import '@fontsource/be-vietnam-pro/400.css';
import '@fontsource/be-vietnam-pro/500.css';
import '@fontsource/be-vietnam-pro/600.css';
import '@fontsource/be-vietnam-pro/700.css';
import App from './App';
import { AnimationConfigProvider } from './context/AnimationConfigContext';
import { TypographyConfigProvider } from './context/TypographyConfigContext';
import './index.css';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <TypographyConfigProvider>
      <AnimationConfigProvider>
        <App />
      </AnimationConfigProvider>
    </TypographyConfigProvider>
  </React.StrictMode>
);
