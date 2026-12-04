import { useEffect, useRef, useState } from 'react';
import { findBackup, proposePlan, RESPONSE_LABELS } from './coordinatorMatching';
import type { DishAssignment, ProposedPlan, RecordedPlan, SavedPlan } from './coordinatorMatching';
import { ACCEPTANCE_STATUS, AssignmentPlanChangedError, fulfillmentOrder, trialLunchStorage } from './officeLunchStorage';
import { countIssue } from './fulfillment';
import { FulfillmentTimeline } from './FulfillmentTimeline';
import type { TrialLunchRequest } from './officeLunchStorage';
import { TRIAL_DISHES } from './trialLunchMenu';
import { isOfficeDemo, officeDemoHref } from './officeDemo';
import './coordinator.css';

const dateFormat = new Intl.DateTimeFormat('en-BD', { dateStyle: 'medium', timeZone: 'UTC' });
const numberFormat = new Intl.NumberFormat('en-BD');

function RequestSlot({ request }: { request: TrialLunchRequest }) {
  const date = new Date(`${request.deliveryDate}T00:00:00Z`);
  return (
    <dl className="coordinator-slot">
      <div><dt>Area</dt><dd>{request.serviceArea}</dd></div>
      <div><dt>Date</dt><dd>{Number.isFinite(date.getTime()) ? dateFormat.format(date) : request.deliveryDate}</dd></div>
      <div><dt>Window (Dhaka)</dt><dd>{request.deliveryWindow}</dd></div>
      <div><dt>Meals</dt><dd>{numberFormat.format(request.mealCount)}</dd></div>
    </dl>
  );
}

function PlanDishes({ plan, shortages, portions }: {
  plan: SavedPlan; shortages: ProposedPlan['shortages']; portions: number;
}) {
  return (
    <>
      <ul className="coordinator-dishes">
        {TRIAL_DISHES.map((dish) => {
          const assignment = plan.assignments.find((item) => item.dish === dish);
          const shortage = shortages.find((item) => item.dish === dish);
          return (
            <li key={dish} className="coordinator-dish">
              <h4>{dish}</h4>
              <p className="coordinator-capacity">{numberFormat.format(portions)} portions required</p>
              {assignment && (
                <>
                  <p className="coordinator-cook">{assignment.cookName}</p>
                  <p className="coordinator-capacity">{numberFormat.format(assignment.availableCapacity)} portions available before assignment</p>
                  <p className="coordinator-reason">{assignment.reason}</p>
                </>
              )}
              {shortage && (
                <>
                  <p className="coordinator-shortage">{numberFormat.format(shortage.unmetPortions)} portions unmet</p>
                  <p className="coordinator-reason">No eligible cook can cover the full dish. Largest remaining capacity for an approved cook in this slot: {numberFormat.format(shortage.bestCapacity)}.</p>
                </>
              )}
            </li>
          );
        })}
      </ul>

      {plan.chickenBackup && (
        <div className="coordinator-backup">
          <h4>Chicken curry backup</h4>
          <p><strong>{plan.chickenBackup.cookName}</strong> · {numberFormat.format(plan.chickenBackup.availableCapacity)} portions available</p>
          <p className="coordinator-reason">{plan.chickenBackup.reason} Capacity shown after the proposed assignments.</p>
        </div>
      )}
    </>
  );
}

function SavedDishes({ request, plan, requests, busy, onOffer }: {
  request: TrialLunchRequest;
  plan: RecordedPlan;
  requests: TrialLunchRequest[];
  busy: boolean;
  onOffer: (backup: DishAssignment) => void;
}) {
  const responses = plan.assignments.filter((item) => item.response !== 'pending');
  return (
    <>
      <ul className="coordinator-dishes">
        {TRIAL_DISHES.map((dish) => {
          const active = plan.assignments.find((item) => item.dish === dish && item.response !== 'declined');
          const backup = active ? undefined : findBackup(request, requests, dish);
          return (
            <li key={dish} className="coordinator-dish">
              <h4>{dish}</h4>
              <p className="coordinator-capacity">{numberFormat.format(request.mealCount)} portions required</p>
              {active ? (
                <>
                  <p className="coordinator-cook">{active.cookName} · {RESPONSE_LABELS[active.response]}</p>
                  <p className="coordinator-capacity">{numberFormat.format(active.availableCapacity)} portions available before assignment</p>
                  <p className="coordinator-reason">{active.reason}</p>
                </>
              ) : (
                <>
                  <p className="coordinator-shortage">{numberFormat.format(request.mealCount)} portions uncovered</p>
                  {backup ? (
                    <>
                      <p className="coordinator-capacity">{backup.cookName} · {numberFormat.format(backup.availableCapacity)} portions available</p>
                      <button type="button" className="coordinator-open coordinator-offer" disabled={busy}
                        onClick={() => onOffer(backup)}>Offer {dish.toLowerCase()} to {backup.cookName}</button>
                    </>
                  ) : <p className="coordinator-reason">No eligible backup for this dish and delivery slot.</p>}
                </>
              )}
            </li>
          );
        })}
      </ul>
      {plan.chickenBackup && !plan.assignments.some((item) => item.dish === 'Chicken curry' && item.response === 'declined') && (
        <div className="coordinator-backup">
          <h4>Chicken curry backup at planning</h4>
          <p><strong>{plan.chickenBackup.cookName}</strong> · {numberFormat.format(plan.chickenBackup.availableCapacity)} portions available</p>
        </div>
      )}
      {responses.length > 0 && (
        <div className="coordinator-history">
          <h4>Assignment history</h4>
          <ul>
            {responses.map((item) => (
              <li key={item.id}>{item.dish} · {item.cookName} · {RESPONSE_LABELS[item.response]}</li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}

function RequestDetail({ request, requests, guided, onLoad, onSave }: {
  request: TrialLunchRequest;
  requests: TrialLunchRequest[];
  guided: boolean;
  onLoad: (requests: TrialLunchRequest[]) => void;
  onSave: (request: TrialLunchRequest) => void;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const inFlight = useRef(false);
  const [proposal, setProposal] = useState<ProposedPlan | null>(null);
  const [action, setAction] = useState<'generating' | 'saving' | 'offering' | null>(null);
  const [error, setError] = useState('');
  const plan = request.plan ?? proposal;
  const shortages = request.plan ? [] : proposal?.shortages ?? [];
  const handoff = fulfillmentOrder(request);
  const issue = handoff && countIssue(handoff);
  const nextOffer = request.plan?.assignments.find((offer) => offer.response === 'pending');

  useEffect(() => { heading.current?.focus(); }, []);

  async function generate() {
    if (inFlight.current) return;
    inFlight.current = true;
    setAction('generating');
    setError('');
    try {
      const latest = await trialLunchStorage.list();
      const current = latest.find((item) => item.reference === request.reference);
      if (!current) throw new Error('Request unavailable');
      onLoad(latest);
      setProposal(current.plan ? null : proposePlan(current, latest));
    } catch {
      setError('The plan couldn’t be generated. Try again.');
    } finally {
      inFlight.current = false;
      setAction(null);
    }
  }

  async function save() {
    if (inFlight.current || !proposal || proposal.shortages.length) return;
    inFlight.current = true;
    setAction('saving');
    setError('');
    try {
      onSave(await trialLunchStorage.saveAssignments(request.reference, proposal));
      setProposal(null);
    } catch (error) {
      if (error instanceof AssignmentPlanChangedError) {
        setProposal(null);
        setError('Capacity changed for this slot. Generate a new plan to continue.');
      } else {
        setError('Assignments couldn’t be saved. Your proposal is still here, and you can try again.');
      }
    } finally {
      inFlight.current = false;
      setAction(null);
    }
  }

  async function offerBackup(backup: DishAssignment) {
    if (inFlight.current) return;
    inFlight.current = true;
    setAction('offering');
    setError('');
    try {
      onSave(await trialLunchStorage.offerBackup(request.reference, backup.dish, backup.cookId));
    } catch (error) {
      if (error instanceof AssignmentPlanChangedError) {
        setError('Capacity or responses changed for this slot. Review the latest assignments.');
        try { onLoad(await trialLunchStorage.list()); } catch { /* Keep the existing view if refreshing fails. */ }
      } else {
        setError('The backup offer couldn’t be saved. Try again.');
      }
    } finally {
      inFlight.current = false;
      setAction(null);
    }
  }

  return (
    <section className="office-panel coordinator-detail" aria-labelledby="detail-heading">
      <h2 id="detail-heading" ref={heading} tabIndex={-1}>{request.officeName}</h2>
      <p className="coordinator-reference">{request.reference}</p>
      <p className="coordinator-status" role="status">{request.status}</p>
      <RequestSlot request={request} />
      {error && <p className="office-alert" role="alert">{error}</p>}
      {handoff && (
        <section className="coordinator-handoff" aria-label="Fulfillment">
          {issue && <p className="office-alert" role="alert">{issue}</p>}
          <a className="office-button coordinator-link" href={guided ? officeDemoHref('/fulfillment', handoff.reference) : `/fulfillment?ref=${encodeURIComponent(handoff.reference)}`}>Open fulfillment</a>
          <FulfillmentTimeline order={handoff} />
        </section>
      )}

      {!request.plan && (
        <button className="office-button" type="button" disabled={action !== null} onClick={generate}>
          {action === 'generating' ? 'Generating…' : proposal ? 'Regenerate plan' : 'Generate proposed plan'}
        </button>
      )}

      {plan && (
        <section className="coordinator-plan" aria-labelledby="plan-heading">
          <h3 id="plan-heading">{request.plan ? 'Saved assignments' : 'Proposed plan'}</h3>
          {request.plan ? (
            <SavedDishes request={request} plan={request.plan} requests={requests} busy={action !== null} onOffer={offerBackup} />
          ) : <PlanDishes plan={plan} shortages={shortages} portions={request.mealCount} />}
          {shortages.length > 0 && <p className="coordinator-shortage" role="status">This request stays under review until every dish has a cook.</p>}
          {guided && nextOffer && (
            <a className="office-button coordinator-link" href={officeDemoHref('/cook/assignments', request.reference, nextOffer.cookId)}>
              Open assignments for {nextOffer.cookName}
            </a>
          )}
          {!request.plan && (
            <button className="office-button" type="button" disabled={action !== null || shortages.length > 0} onClick={save}>
              {action === 'saving' ? 'Saving assignments…' : 'Save assignments'}
            </button>
          )}
        </section>
      )}
    </section>
  );
}

export function CoordinatorPage() {
  const guided = isOfficeDemo();
  const [requests, setRequests] = useState<TrialLunchRequest[]>([]);
  const [checking, setChecking] = useState(true);
  const [readError, setReadError] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [selectedReference, setSelectedReference] = useState(() => new URLSearchParams(window.location.search).get('ref'));
  const selected = requests.find((request) => request.reference === selectedReference);

  useEffect(() => {
    let active = true;
    void trialLunchStorage.list().then((saved) => {
      if (active) setRequests(saved);
    }, () => {
      if (active) setReadError(true);
    }).finally(() => {
      if (active) setChecking(false);
    });
    return () => { active = false; };
  }, [loadAttempt]);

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
          <h1>Coordinator dashboard</h1>
          <p>Review office lunch requests and propose assignments for the Mirpur 10 demo team.</p>
          {!guided && <span className="office-storage-notice">Same-device demo · This browser only</span>}
        </div>

        {checking ? <p role="status">Loading office requests…</p> : readError ? (
          <div className="office-panel">
            <p className="office-alert" role="alert">Requests couldn’t be loaded from this browser.</p>
            <button className="office-button" type="button" onClick={() => {
              setChecking(true);
              setReadError(false);
              setLoadAttempt((attempt) => attempt + 1);
            }}>Retry loading</button>
          </div>
        ) : requests.length === 0 ? (
          <section className="office-panel" aria-labelledby="requests-empty">
            <h2 id="requests-empty">No office requests yet</h2>
            <p>Submit a demo trial lunch request in this browser to start a plan.</p>
            <a className="office-button coordinator-link" href={guided ? officeDemoHref('/office/request') : '/office/request'}>Request office lunch</a>
          </section>
        ) : (
          <div className="coordinator-layout">
            <section className="office-panel" aria-labelledby="requests-heading">
              <h2 id="requests-heading">Office requests</h2>
              <ul className="coordinator-requests">
                {requests.map((request) => (
                  <li key={request.reference} className="coordinator-request">
                    <h3>{request.officeName}</h3>
                    <p className="coordinator-reference">{request.reference}</p>
                    <RequestSlot request={request} />
                    <p className="coordinator-status" data-saved={request.status === ACCEPTANCE_STATUS}>{request.status}</p>
                    <button type="button" className="coordinator-open" aria-label={`Open request ${request.reference}`}
                      aria-pressed={selectedReference === request.reference} onClick={() => setSelectedReference(request.reference)}>
                      Open request
                    </button>
                  </li>
                ))}
              </ul>
            </section>
            {selected ? (
              <RequestDetail key={selected.reference} request={selected} requests={requests} guided={guided} onLoad={setRequests} onSave={(saved) => {
                setRequests((current) => current.map((item) => item.reference === saved.reference ? saved : item));
              }} />
            ) : (
              <section className="office-panel" aria-labelledby="select-heading">
                <h2 id="select-heading">Choose a request</h2>
                <p>Open a request to review its delivery slot and propose cooks for each dish.</p>
              </section>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
