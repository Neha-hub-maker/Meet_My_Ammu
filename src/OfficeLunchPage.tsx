import { useEffect, useRef, useState } from 'react';
import type { ChangeEvent, FormEvent, PropsWithChildren } from 'react';
import {
  DEMO_PRICE_PER_MEAL, trialLunchStorage,
} from './officeLunchStorage';
import { DELIVERED_STATUS, isFulfillmentStatus } from './fulfillment';
import type { TrialLunchInput, TrialLunchReceipt } from './officeLunchStorage';
import { LUNCH_WINDOWS, SERVICE_AREA, TRIAL_MENU } from './trialLunchMenu';
import { isOfficeDemo, officeDemoHref } from './officeDemo';
import './officeLunch.css';

const DEFAULT_FIELDS = {
  officeName: '', serviceArea: SERVICE_AREA, contactName: '', workEmail: '',
  deliveryDate: '', deliveryWindow: '', mealCount: '50', deliveryNotes: '',
};
type Fields = typeof DEFAULT_FIELDS;
type FieldName = keyof Fields;
type Errors = Partial<Record<FieldName, string>>;

const dhakaCalendar = new Intl.DateTimeFormat('en', {
  timeZone: 'Asia/Dhaka', year: 'numeric', month: '2-digit', day: '2-digit',
});
const dateDisplay = new Intl.DateTimeFormat('en-BD', { dateStyle: 'long', timeZone: 'UTC' });
const numbers = new Intl.NumberFormat('en-BD');
const taka = (amount: number) => `৳${numbers.format(amount)}`;

function firstDeliveryDate() {
  const parts = new Map(dhakaCalendar.formatToParts().map(({ type, value }) => [type, value]));
  const today = new Date(`${parts.get('year')}-${parts.get('month')}-${parts.get('day')}T00:00:00Z`);
  today.setUTCDate(today.getUTCDate() + 1);
  return today.toISOString().slice(0, 10);
}

function initialFields(guided: boolean): Fields {
  if (!guided) return DEFAULT_FIELDS;
  return {
    ...DEFAULT_FIELDS,
    officeName: 'Demo Office',
    contactName: 'Demo Contact',
    workEmail: 'lunch@example.test',
    deliveryDate: firstDeliveryDate(),
    deliveryWindow: LUNCH_WINDOWS[0],
  };
}

function parseDeliveryDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value ? date : null;
}

function parseMealCount(value: string) {
  const count = Number(value);
  return Number.isSafeInteger(count) && count > 0 && Number.isSafeInteger(count * DEMO_PRICE_PER_MEAL)
    ? count : null;
}

function validate(fields: Fields, minDate: string): Errors {
  const errors: Errors = {};
  if (!fields.officeName.trim()) errors.officeName = 'Enter an office name.';
  if (fields.serviceArea !== SERVICE_AREA) errors.serviceArea = 'Choose Mirpur 10 for this demo.';
  if (!fields.contactName.trim()) errors.contactName = 'Enter a contact name.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fields.workEmail.trim())) {
    errors.workEmail = 'Enter a valid work email, such as admin@example.com.';
  }
  if (!parseDeliveryDate(fields.deliveryDate) || fields.deliveryDate < minDate) {
    errors.deliveryDate = 'Choose a date after today in Dhaka.';
  }
  if (!LUNCH_WINDOWS.some((window) => window === fields.deliveryWindow)) errors.deliveryWindow = 'Choose a lunch delivery window.';
  if (parseMealCount(fields.mealCount) === null) errors.mealCount = 'Enter a positive whole number of meals.';
  return errors;
}

function makeReference() {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  const suffix = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('').toUpperCase();
  return `LUNCH-${suffix}`;
}

function Field({ name, label, error, hint, children }: PropsWithChildren<{
  name: FieldName; label: string; error?: string; hint?: string;
}>) {
  return (
    <div className="office-field">
      <label htmlFor={name}>{label}</label>
      {children}
      {hint && <p className="office-hint" id={`${name}-hint`}>{hint}</p>}
      {error && <p className="office-field-error" id={`${name}-error`}>{error}</p>}
    </div>
  );
}

export function OfficeLunchPage() {
  const guided = isOfficeDemo();
  const [fields, setFields] = useState(() => initialFields(guided));
  const [validation, setValidation] = useState<Errors | null>(null);
  const [checking, setChecking] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [readError, setReadError] = useState(false);
  const [receipt, setReceipt] = useState<TrialLunchReceipt | null>(null);
  const pendingReference = useRef<string | null>(null);
  const inFlight = useRef(false);
  const receiptHeading = useRef<HTMLHeadingElement>(null);
  const minDate = firstDeliveryDate();
  const errors = validation ?? {};
  const mealCount = parseMealCount(fields.mealCount);
  const deliveryDate = parseDeliveryDate(fields.deliveryDate);
  const quotedTotal = mealCount === null ? null : mealCount * DEMO_PRICE_PER_MEAL;

  useEffect(() => {
    let active = true;
    const reference = new URLSearchParams(window.location.search).get('ref');
    const loadReceipt = guided
      ? reference ? trialLunchStorage.get(reference) : Promise.resolve(null)
      : trialLunchStorage.latest();
    void loadReceipt.then((saved) => {
      if (active) setReceipt(saved);
    }, () => {
      if (active) setReadError(true);
    }).finally(() => {
      if (active) setChecking(false);
    });
    return () => { active = false; };
  }, [guided]);

  useEffect(() => {
    if (receipt && !checking) receiptHeading.current?.focus();
  }, [receipt, checking]);

  function fieldProps(name: FieldName, hint = false) {
    const describedBy = [hint && `${name}-hint`, errors[name] && `${name}-error`].filter(Boolean).join(' ');
    return {
      id: name,
      name,
      value: fields[name],
      'aria-invalid': errors[name] ? true : undefined,
      'aria-describedby': describedBy || undefined,
      onChange(event: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) {
        const nextFields = { ...fields, [name]: event.currentTarget.value };
        pendingReference.current = null;
        setFields(nextFields);
        if (validation) setValidation(validate(nextFields, firstDeliveryDate()));
      },
    };
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current) return;
    const form = event.currentTarget;
    const currentErrors = validate(fields, firstDeliveryDate());
    setValidation(currentErrors);
    const firstError = Object.keys(currentErrors)[0];
    if (firstError) {
      const control = form.elements.namedItem(firstError);
      if (control instanceof HTMLElement) requestAnimationFrame(() => control.focus());
      return;
    }

    const input: TrialLunchInput = {
      ...fields,
      officeName: fields.officeName.trim(),
      contactName: fields.contactName.trim(),
      workEmail: fields.workEmail.trim(),
      deliveryNotes: fields.deliveryNotes.trim(),
      mealCount: Number(fields.mealCount),
    };
    inFlight.current = true;
    setSaving(true);
    setSaveError('');
    try {
      pendingReference.current ??= makeReference();
      const saved = await trialLunchStorage.save(pendingReference.current, input);
      if (guided) window.history.replaceState(null, '', officeDemoHref('/office/request', saved.reference));
      setReceipt(saved);
      setReadError(false);
    } catch {
      setSaveError('We couldn’t save your request. Your details are still here. Select Request trial lunch to retry.');
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  }

  function reset() {
    pendingReference.current = null;
    if (guided) window.history.replaceState(null, '', officeDemoHref('/office/request'));
    setFields(initialFields(guided));
    setValidation(null);
    setReceipt(null);
    requestAnimationFrame(() => document.getElementById('officeName')?.focus());
  }

  return (
    <div className="office-page">
      <header className="office-header">
        <div className="office-shell">
          <a className="wordmark" href="/">Meet_My_Ammu</a>
          <a className="office-back" href="/">Back to lunch</a>
        </div>
      </header>

      <main className="office-shell office-main">
        {checking ? <p role="status">Checking for a saved request…</p> : receipt ? (
          <section className="office-receipt office-panel" aria-labelledby="receipt-heading">
            <h1 id="receipt-heading" ref={receiptHeading} tabIndex={-1}>Trial lunch requested</h1>
            <p className="office-status">{receipt.status}</p>
            <dl className="office-summary">
              <div><dt>Request reference</dt><dd>{receipt.reference}</dd></div>
              <div><dt>Indicative demo quote</dt><dd>{taka(receipt.quotedTotal)}</dd></div>
            </dl>
            <p>{receipt.status === DELIVERED_STATUS ? 'The office recipient confirmed receipt.'
              : isFulfillmentStatus(receipt.status) ? 'Cooks have accepted every dish. Delivery is pending confirmation.'
                : 'Cook capacity and delivery are pending confirmation.'}</p>
            {!guided && <p className="office-storage-notice">{trialLunchStorage.saveNotice}</p>}
            <div className="office-receipt-actions">
              {guided && <a className="office-button office-button-link" href={officeDemoHref('/coordinator', receipt.reference)}>Open in coordinator</a>}
              <a className="office-button office-button-link" href={guided ? officeDemoHref('/office/track', receipt.reference) : `/office/track?ref=${encodeURIComponent(receipt.reference)}`}>Track this request</a>
              <button className="office-button" type="button" onClick={reset}>Start another request</button>
            </div>
          </section>
        ) : (
          <>
            <div className="office-intro">
              <h1>{guided ? 'Office lunch demo' : 'Request office lunch'}</h1>
              {guided ? (
                <>
                  <p>This demo uses fictional data saved in this browser. The form is ready with a sample 50-meal request.</p>
                  <ol className="office-demo-steps">
                    <li>Submit the request as the office.</li>
                    <li>Generate and save the plan as the coordinator.</li>
                    <li>Accept each dish as its assigned cook.</li>
                    <li>Record packing, pickup and receipt, then check the tracker.</li>
                  </ol>
                </>
              ) : (
                <>
                  <p>Schedule a trial lunch for your team. Use fictional office and contact details.</p>
                  <span className="office-storage-notice">{trialLunchStorage.modeLabel}</span>
                </>
              )}
            </div>
            {readError && <p className="office-alert" role="alert">Saved requests couldn’t be loaded. You can still fill out the form and try saving.</p>}

            <form className="office-form" onSubmit={submit} noValidate>
              <div className="office-details">
                <section className="office-panel" aria-labelledby="office-details-heading">
                  <h2 id="office-details-heading">Office details</h2>
                  <fieldset className="office-fields" disabled={saving} aria-labelledby="office-details-heading">
                    <Field name="officeName" label="Office name" error={errors.officeName}>
                      <input {...fieldProps('officeName')} type="text" required />
                    </Field>
                    <Field name="serviceArea" label="Service area" error={errors.serviceArea}>
                      <select {...fieldProps('serviceArea')} required><option>{SERVICE_AREA}</option></select>
                    </Field>
                    <Field name="contactName" label="Contact name" error={errors.contactName}>
                      <input {...fieldProps('contactName')} type="text" required />
                    </Field>
                    <Field name="workEmail" label="Work email" error={errors.workEmail}>
                      <input {...fieldProps('workEmail')} type="email" required />
                    </Field>
                  </fieldset>
                </section>

                <section className="office-panel" aria-labelledby="trial-details-heading">
                  <h2 id="trial-details-heading">Trial lunch details</h2>
                  <fieldset className="office-fields" disabled={saving} aria-labelledby="trial-details-heading">
                    <Field name="deliveryDate" label="Delivery date" error={errors.deliveryDate}>
                      <input {...fieldProps('deliveryDate')} type="date" min={minDate} required />
                    </Field>
                    <Field name="deliveryWindow" label="Delivery window (Dhaka time)" error={errors.deliveryWindow}>
                      <select {...fieldProps('deliveryWindow')} required>
                        <option value="">Choose a window</option>
                        {LUNCH_WINDOWS.map((window) => <option key={window}>{window}</option>)}
                      </select>
                    </Field>
                    <Field name="mealCount" label="Meal count" error={errors.mealCount}>
                      <input {...fieldProps('mealCount')} type="number" min="1" step="1" inputMode="numeric" required />
                    </Field>
                    <div className="office-demo-menu">
                      <p>Demo set menu</p>
                      <span>{TRIAL_MENU}</span>
                    </div>
                    <div className="office-full-width">
                      <Field name="deliveryNotes" label="Delivery notes (optional)" hint="Enter demo details only.">
                        <textarea {...fieldProps('deliveryNotes', true)} rows={3} />
                      </Field>
                    </div>
                  </fieldset>
                </section>
              </div>

              <section className="office-review office-panel" aria-labelledby="review-heading">
                <h2 id="review-heading">Review and submit</h2>
                <dl className="office-summary">
                  <div><dt>Date</dt><dd>{deliveryDate ? dateDisplay.format(deliveryDate) : 'Choose a date'}</dd></div>
                  <div><dt>Window</dt><dd>{fields.deliveryWindow || 'Choose a window'}</dd></div>
                  <div><dt>Meals</dt><dd>{mealCount === null ? '—' : numbers.format(mealCount)}</dd></div>
                  <div><dt>Menu</dt><dd>{TRIAL_MENU}</dd></div>
                  <div><dt>Sample price per meal</dt><dd>{taka(DEMO_PRICE_PER_MEAL)} BDT</dd></div>
                </dl>
                <div className="office-quote" aria-live="polite" aria-atomic="true">
                  <span>Indicative demo quote</span>
                  <strong>{quotedTotal === null ? '—' : taka(quotedTotal)}</strong>
                </div>
                {saveError && <p className="office-alert" role="alert">{saveError}</p>}
                <button className="office-button" type="submit" disabled={saving}>
                  {saving ? 'Saving request…' : 'Request trial lunch'}
                </button>
              </section>
            </form>
          </>
        )}
      </main>
    </div>
  );
}
