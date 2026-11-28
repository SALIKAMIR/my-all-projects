import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App';
import { installApiClient } from './auth/api';
import './index.css';

// Attach the HttpOnly session cookie to every API call and handle 401 globally.
installApiClient();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
