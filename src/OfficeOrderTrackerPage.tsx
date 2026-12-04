import { useEffect, useState } from 'react';
import { isOfficeDemo } from './officeDemo';
import { CONFIRMED_STATUS, PACKED_STATUS, PICKED_UP_STATUS, DELIVERED_STATUS, countIssue } from './fulfillment';
import { fulfillmentOrder, trialLunchStorage } from './officeLunchStorage';
import type { TrialLunchRequest } from './officeLunchStorage';
import './officeLunch.css';
import './officeOrderTracker.css';

const stages = [CONFIRMED_STATUS, PACKED_STATUS, PICKED_UP_STATUS, DELIVERED_STATUS] as const;
const dateFormat = new Intl.DateTimeFormat('en-BD', { dateStyle: 'long', timeZone: 'UTC' });
const numberFormat = new Intl.NumberFormat('en-BD');

function OrderProgress({ request }: { request: TrialLunchRequest }) {
  const order = fulfillmentOrder(request);
  const currentStage = order ? stages.indexOf(order.status) : -1;
  const hold = order && countIssue(order);
  const date = new Date(`${request.deliveryDate}T00:00:00Z`);

  return (
    <div className="order-tracker-layout">
      <section className="office-panel" aria-labelledby="order-details">
        <h2 id="order-details">Request details</h2>
        <dl className="office-summary">
          <div><dt>Request reference</dt><dd>{request.reference}</dd></div>
          <div><dt>Menu</dt><dd>{request.menu}</dd></div>
          <div><dt>Meals</dt><dd>{numberFormat.format(request.mealCount)}</dd></div>
          <div><dt>Delivery date</dt><dd>{Number.isFinite(date.getTime()) ? dateFormat.format(date) : request.deliveryDate}</dd></div>
          <div><dt>Delivery window</dt><dd>{request.deliveryWindow} (Dhaka)</dd></div>
        </dl>
      </section>
      <section className="office-panel" aria-labelledby="order-progress">
        <h2 id="order-progress">Order progress</h2>
        <div role="status">
          <p className="order-tracker-status">{hold ? 'Packing on hold' : request.status}</p>
          {hold && <p className="office-alert">{hold}</p>}
        </div>
        <ol className="order-tracker-stages">
          {stages.map((stage, index) => (
            <li key={stage} aria-current={index === currentStage ? 'step' : undefined}>
              <strong>{stage}</strong>
              <span>{index <= currentStage ? 'Complete' : hold && index === 1 ? 'On hold' : 'Pending'}</span>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}

export function OfficeOrderTrackerPage() {
  const guided = isOfficeDemo();
  const reference = new URLSearchParams(window.location.search).get('ref')?.trim() ?? '';
  const [request, setRequest] = useState<TrialLunchRequest | null>();
  const [readError, setReadError] = useState(false);

  useEffect(() => {
    if (!reference) return;
    let active = true;
    let revision = 0;
    function load() {
      const current = ++revision;
      void trialLunchStorage.get(reference).then((saved) => {
        if (!active || current !== revision) return;
        setRequest(saved);
        setReadError(false);
      }, () => {
        if (active && current === revision) setReadError(true);
      });
    }
    load();
    window.addEventListener('storage', load);
    window.addEventListener('pageshow', load);
    return () => {
      active = false;
      window.removeEventListener('storage', load);
      window.removeEventListener('pageshow', load);
    };
  }, [reference]);

  return (
    <div className="office-page">
      <header className="office-header">
        <div className="office-shell">
          <a className="wordmark" href="/">Meet_My_Ammu</a>
          <a className="office-back" href="/">Back to lunch</a>
        </div>
      </header>
      <main className="office-shell office-main">
        <div className="office-intro">
          <h1>Track office lunch</h1>
          {(!guided || !reference) && <p>Enter the reference from your office lunch request.</p>}
          {!guided && <span className="office-storage-notice">{trialLunchStorage.modeLabel}</span>}
        </div>
        <form className="office-panel order-tracker-search" action="/office/track">
          {guided && <input type="hidden" name="demo" value="1" />}
          <div className="office-field">
            <label htmlFor="order-reference">Request reference</label>
            <input id="order-reference" name="ref" defaultValue={reference} required />
          </div>
          <button className="office-button" type="submit">Track request</button>
        </form>
        {reference && (readError ? (
          <p className="office-alert" role="alert">The request couldn’t be loaded. Refresh to try again.</p>
        ) : request === undefined ? (
          <p role="status">Loading request…</p>
        ) : request ? (
          <OrderProgress request={request} />
        ) : (
          <p className="office-alert" role="status">No request with that reference is saved in this browser. Check your receipt and try again.</p>
        ))}
      </main>
    </div>
  );
}
