import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { LunchPage } from './LunchPage';
import './styles.css';

const root = document.getElementById('root');

if (!root) {
  throw new Error('The application root is missing.');
}

createRoot(root).render(
  <StrictMode>
    <LunchPage />
  </StrictMode>,
);
