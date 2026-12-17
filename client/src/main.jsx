import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { AnimationConfigProvider } from './context/AnimationConfigContext';
import './index.css';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <AnimationConfigProvider>
      <App />
    </AnimationConfigProvider>
  </React.StrictMode>
);
