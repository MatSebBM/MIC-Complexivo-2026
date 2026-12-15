import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { GoogleOAuthProvider } from '@react-oauth/google';
import 'primeicons/primeicons.css';
import './styles/themes.css';
import './styles/styles.css';
import { ThemeProvider } from './components/ThemeSwitcher';
import App from './App.tsx';

const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID || '';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider>
      <GoogleOAuthProvider clientId={googleClientId} locale="es">
        <App />
      </GoogleOAuthProvider>
    </ThemeProvider>
  </StrictMode>,
);
