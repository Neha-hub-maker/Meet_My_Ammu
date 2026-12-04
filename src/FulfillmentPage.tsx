import { useEffect, useRef, useState } from 'react';
import { CONFIRMED_STATUS, countIssue, DELIVERED_STATUS, DEMO_PICKUP_POINT, PACKED_STATUS, PICKED_UP_STATUS, readFulfillment } from './fulfillment';
import type { FulfillmentAction, FulfillmentOrder } from './fulfillment';
import { FulfillmentTimeline } from './FulfillmentTimeline';
import { trialLunchStorage } from './officeLunchStorage';
import { isOfficeDemo, officeDemoHref } from './officeDemo';

const ROLES = ['Team lead', 'Rider', 'Office recipient'] as const;
type Role = (typeof ROLES)[number];
const deliveryDate = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeZone: 'UTC' });

function OrderHandoff({ order, guided, onSave }: {
  order: FulfillmentOrder;
  guided: boolean;
  onSave: (order: FulfillmentOrder) => void;
}) {
  const progress = readFulfillment(order.events, order.mealCount);
  const [role, setRole] = useState<Role>('Team lead');
  const [count, setCount] = useState(progress?.boxCount?.toString() ?? '');
  const [countError, setCountError] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const [saving, setSaving] = useState(false);
  const inFlight = useRef(false);
  const countInput = useRef<HTMLInputElement>(null);
  const issue = countIssue(order);
  const date = new Date(`${order.deliveryDate}T00:00:00Z`);
  const boxCount = count.trim() ? Number(count) : NaN;
  const validCount = Number.isSafeInteger(boxCount) && boxCount >= 0;

  async function save(action: FulfillmentAction) {
    if (inFlight.current) return;
    inFlight.current = true;
    setSaving(true);
    setSaveError(false);
    try {
      onSave(await trialLunchStorage.saveFulfillment(order.reference, action));
    } catch {
      setSaveError(true);
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  }

  return (
    <div className="fulfillment-layout">
      <section className="office-panel fulfillment-order" aria-labelledby="handoff-order-heading">
        <h2 id="handoff-order-heading">Order handoff</h2>
        <p className="coordinator-status" role="status">{order.status}</p>
        <dl className="office-summary">
          <div><dt>Request reference</dt><dd>{order.reference}</dd></div>
          <div><dt>Requested meals</dt><dd>{order.mealCount}</dd></div>
          <div><dt>Delivery date</dt><dd>{Number.isFinite(date.getTime()) ? deliveryDate.format(date) : order.deliveryDate}</dd></div>
          <div><dt>Delivery window (Dhaka)</dt><dd>{order.deliveryWindow}</dd></div>
          <div><dt>Fictional pickup point</dt><dd>{DEMO_PICKUP_POINT}</dd></div>
          <div><dt>Packed boxes</dt><dd>{progress?.boxCount ?? 'Awaiting count'}</dd></div>
        </dl>
        {issue && <p className="office-alert fulfillment-issue" role="alert">{issue}</p>}
      </section>

      <section className="office-panel fulfillment-controls" aria-labelledby="fulfillment-role-heading">
        <h2 id="fulfillment-role-heading">Simulated demo role</h2>
        <div className="fulfillment-roles" role="group" aria-labelledby="fulfillment-role-heading">
          {ROLES.map((option) => (
            <button className="coordinator-open" key={option} type="button" aria-pressed={option === role}
              onClick={() => setRole(option)}>{option}</button>
          ))}
        </div>
        {guided && order.status === PACKED_STATUS && role !== 'Rider' &&
          <p>Next, choose <strong>Rider</strong> to confirm pickup.</p>}
        {guided && order.status === PICKED_UP_STATUS && role !== 'Office recipient' &&
          <p>Next, choose <strong>Office recipient</strong> to confirm receipt.</p>}

        {saveError && <p className="office-alert" role="alert">The handoff couldn’t be saved. Refresh to check the current status, then try again.</p>}
        {role === 'Team lead' && (order.status === CONFIRMED_STATUS ? (
          <form noValidate onSubmit={(event) => {
            event.preventDefault();
            if (!validCount) {
              setCountError(true);
              countInput.current?.focus();
              return;
            }
            void save({ type: 'pack', boxCount });
          }}>
            <div className="office-field">
              <label htmlFor="packed-box-count">Packed box count</label>
              <input ref={countInput} type="number" inputMode="numeric" min="0" step="1" id="packed-box-count"
                required value={count} aria-invalid={countError || undefined} disabled={saving}
                aria-describedby={countError ? 'pack-count-hint pack-count-error' : 'pack-count-hint'} onChange={(event) => {
                  setCount(event.currentTarget.value);
                  setCountError(false);
                }} />
              <p id="pack-count-hint" className="office-hint">Record {order.mealCount} boxes to mark the order Packed.</p>
              {guided && order.mealCount === 50 && progress?.boxCount === null &&
                <p className="office-hint">To try the packing check, enter 49 and select Save count issue. Then correct the count to 50.</p>}
              {countError && <p id="pack-count-error" className="office-field-error">Enter a whole number of boxes, 0 or more.</p>}
            </div>
            <button className="office-button" type="submit" disabled={saving}>
              {saving ? 'Saving…' : validCount && boxCount !== order.mealCount ? 'Save count issue' : 'Mark Packed'}
            </button>
          </form>
        ) : <p>{progress?.boxCount} boxes were packed for this order.</p>)}

        {role === 'Rider' && (order.status === PICKED_UP_STATUS || order.status === DELIVERED_STATUS ? (
          <p>Pickup confirmed for {progress?.boxCount} boxes.</p>
        ) : (
          <>
            <p>{order.status === PACKED_STATUS ? `Collect ${progress?.boxCount} packed boxes from the demo packing hub.`
              : 'Pickup opens after the team lead records a matching packed count.'}</p>
            <button className="office-button" type="button" disabled={saving || order.status !== PACKED_STATUS}
              onClick={() => void save({ type: 'pickup' })}>Confirm pickup</button>
          </>
        ))}

        {role === 'Office recipient' && (order.status === DELIVERED_STATUS ? (
          <p>Office receipt confirmed. The confirmation time is in the handoff history.</p>
        ) : (
          <>
            <p>{order.status === PICKED_UP_STATUS ? `Confirm when the office receives all ${progress?.boxCount} boxes.`
              : 'Receipt confirmation opens after the rider confirms pickup.'}</p>
            <button className="office-button" type="button" disabled={saving || order.status !== PICKED_UP_STATUS}
              onClick={() => void save({ type: 'deliver' })}>Confirm receipt</button>
          </>
        ))}
        {guided && order.status === DELIVERED_STATUS && (
          <a className="office-button office-button-link office-demo-next" href={officeDemoHref('/office/track', order.reference)}>
            Track this request
          </a>
        )}
      </section>

      <section className="office-panel fulfillment-record" aria-label="Handoff history">
        <FulfillmentTimeline order={order} />
      </section>
    </div>
  );
}

export function FulfillmentPage() {
  const guided = isOfficeDemo();
  const [orders, setOrders] = useState<FulfillmentOrder[] | null>(null);
  const [readError, setReadError] = useState(false);
  const [reference, setReference] = useState(() => new URLSearchParams(window.location.search).get('ref'));
  const selected = reference ? orders?.find((order) => order.reference === reference) : orders?.[0];

  useEffect(() => {
    let active = true;
    void trialLunchStorage.fulfillmentOrders().then((orders) => {
      if (active) setOrders(orders);
    }, () => {
      if (active) setReadError(true);
    });
    return () => { active = false; };
  }, []);

  return (
    <div className="office-page">
      <header className="office-header">
        <div className="office-shell">
          <a className="wordmark" href="/">Meet_My_Ammu</a>
          <a className="office-back" href="/">Back to home</a>
        </div>
      </header>
      <main className="office-shell office-main">
        <div className="office-intro">
          <h1>Packing & delivery</h1>
          <p>Record the lunch handoff from packed boxes to office receipt.</p>
          {!guided && <span className="office-storage-notice">Same-device demo · This browser only</span>}
        </div>

        {readError ? <p className="office-alert" role="alert">Orders couldn’t be loaded from this browser. Refresh to try again.</p>
          : !orders ? <p role="status">Loading orders…</p>
            : orders.length === 0 ? (
              <section className="office-panel">
                <h2>No confirmed orders yet</h2>
                <p>Orders become available for packing once every dish is accepted.</p>
                <a className="office-button coordinator-link" href={guided ? officeDemoHref('/coordinator', reference ?? undefined) : '/coordinator'}>Open coordinator demo</a>
              </section>
            ) : (
              <>
                <div className="office-panel office-field fulfillment-picker">
                  <label htmlFor="fulfillment-reference">Choose an order</label>
                  <select id="fulfillment-reference" value={selected?.reference ?? ''} onChange={(event) => {
                    const next = event.currentTarget.value;
                    const url = new URL(window.location.href);
                    url.searchParams.set('ref', next);
                    window.history.replaceState(null, '', url);
                    setReference(next);
                  }}>
                    {!selected && <option value="" disabled>Choose a confirmed order</option>}
                    {orders.map((order) => <option key={order.reference} value={order.reference}>{order.reference}</option>)}
                  </select>
                </div>
                {selected ? <OrderHandoff key={selected.reference} order={selected} guided={guided} onSave={(saved) => {
                  setOrders((current) => current?.map((order) => order.reference === saved.reference ? saved : order) ?? null);
                }} /> : <p role="status">This reference is unavailable for fulfillment. Choose an order to continue.</p>}
              </>
            )}
      </main>
    </div>
  );
}
