import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { LunchPage } from './LunchPage';
import { OfficeLunchPage } from './OfficeLunchPage';
import './styles.css';

const root = document.getElementById('root');

if (!root) {
  throw new Error('The application root is missing.');
}

const officeRequest = window.location.pathname.replace(/\/$/, '') === '/office/request';
if (officeRequest) document.title = 'Request office lunch | Meet_My_Ammu';

createRoot(root).render(
  <StrictMode>
    {officeRequest ? <OfficeLunchPage /> : <LunchPage />}
  </StrictMode>,
);
