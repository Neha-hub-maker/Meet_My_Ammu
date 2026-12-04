import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { CoordinatorPage } from './CoordinatorPage';
import { CookEarningsPage } from './CookEarningsPage';
import { CookAssignmentsPage } from './CookAssignmentsPage';
import { FulfillmentPage } from './FulfillmentPage';
import { LunchPage } from './LunchPage';
import { OfficeLunchPage } from './OfficeLunchPage';
import { OfficeOrderTrackerPage } from './OfficeOrderTrackerPage';
import './styles.css';

const root = document.getElementById('root');

if (!root) {
  throw new Error('The application root is missing.');
}

const path = window.location.pathname.replace(/\/$/, '');
let Page = LunchPage;
if (path === '/office/request') {
  Page = OfficeLunchPage;
  document.title = 'Request office lunch | Meet_My_Ammu';
} else if (path === '/office/track') {
  Page = OfficeOrderTrackerPage;
  document.title = 'Track office lunch | Meet_My_Ammu';
} else if (path === '/coordinator') {
  Page = CoordinatorPage;
  document.title = 'Coordinator dashboard | Meet_My_Ammu';
} else if (path === '/cook/assignments') {
  Page = CookAssignmentsPage;
} else if (path === '/cook/earnings') {
  Page = CookEarningsPage;
} else if (path === '/fulfillment') {
  Page = FulfillmentPage;
  document.title = 'Packing & delivery | Meet_My_Ammu';
}

createRoot(root).render(
  <StrictMode>
    <Page />
  </StrictMode>,
);
