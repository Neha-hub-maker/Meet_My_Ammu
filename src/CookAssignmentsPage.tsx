import { useEffect, useRef, useState } from 'react';
import { DEMO_BDT_PER_PORTION, DEMO_COOKS, RESPONSE_LABELS } from './coordinatorMatching';
import type { AssignmentOffer, AssignmentResponse } from './coordinatorMatching';
import { REASSIGNMENT_STATUS, trialLunchStorage } from './officeLunchStorage';
import type { CookAssignment, TrialLunchRequest } from './officeLunchStorage';
import { isFulfillmentStatus } from './fulfillment';
import { isOfficeDemo, officeDemoHref } from './officeDemo';
import { assignmentReadyBy, LUNCH_TIME_ZONE } from './trialLunchMenu';
import { BANGLA_DISHES, LANGUAGES, useCookLanguage } from './cookLanguage';
import type { Language } from './cookLanguage';
import './cookAssignments.css';

const BANGLA_STATUSES: Record<AssignmentOffer['response'], string> = {
  pending: 'উত্তরের অপেক্ষায়', accepted: 'গৃহীত', declined: 'প্রত্যাখ্যাত',
};
const COPY = {
  en: {
    heading: 'Cook assignments', back: 'Back to home', language: 'Language',
    intro: 'Review each dish and its ready-by time, then respond.', mode: 'Fictional demo · This browser only',
    picker: 'Choose a demo cook', portions: 'Portions', ready: 'Ready by (Dhaka)', payout: 'Demo payout',
    reference: 'Request reference', accept: 'Accept', decline: 'Decline', cancel: 'Cancel',
    confirm: 'Confirm decline', question: 'Decline this assignment?',
    loading: 'Loading assignments…', empty: 'No assignments yet for this cook.',
    loadError: 'Couldn’t load assignments. Reload the page to try again.',
    saveError: 'Couldn’t save your response. Try again.',
  },
  bn: {
    heading: 'রান্নার কাজ', back: 'মূল পাতায় ফিরুন', language: 'ভাষা',
    intro: 'বরাদ্দ করা পদ ও সময় দেখে আপনার উত্তর দিন।', mode: 'কাল্পনিক ডেমো · শুধু এই ব্রাউজারে',
    picker: 'ডেমো রাঁধুনি বেছে নিন', portions: 'পরিবেশনের সংখ্যা', ready: 'প্রস্তুত রাখার শেষ সময় (ঢাকা)',
    payout: 'ডেমো পারিশ্রমিক', reference: 'অনুরোধ নম্বর', accept: 'গ্রহণ করুন', decline: 'প্রত্যাখ্যান করুন',
    cancel: 'বাতিল করুন', confirm: 'প্রত্যাখ্যান নিশ্চিত করুন', question: 'এই কাজটি প্রত্যাখ্যান করবেন?',
    loading: 'কাজের তালিকা লোড হচ্ছে…', empty: 'এই রাঁধুনির জন্য এখনো কোনো কাজ বরাদ্দ হয়নি।',
    loadError: 'কাজের তালিকা লোড করা যায়নি। পেজটি আবার খুলুন।',
    saveError: 'উত্তর সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।',
  },
};

function formatters(locale: string) {
  return {
    numbers: new Intl.NumberFormat(locale),
    readyTime: new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short', timeZone: LUNCH_TIME_ZONE }),
  };
}

const FORMATS = { en: formatters('en-GB'), bn: formatters('bn-BD') };
function readyBy({ deliveryDate, deliveryWindow }: CookAssignment, formatter: Intl.DateTimeFormat) {
  const timestamp = assignmentReadyBy(deliveryDate, deliveryWindow);
  return timestamp ? formatter.format(new Date(timestamp)) : `${deliveryDate} · ${deliveryWindow}`;
}

function AssignmentCard({ assignment, language, onResponse }: {
  assignment: CookAssignment;
  language: Language;
  onResponse?: () => void;
}) {
  const [offer, setOffer] = useState(assignment.offer);
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);
  const inFlight = useRef(false);
  const copy = COPY[language];
  const { numbers, readyTime } = FORMATS[language];
  const statuses = language === 'bn' ? BANGLA_STATUSES : RESPONSE_LABELS;

  async function respond(response: AssignmentResponse) {
    if (inFlight.current || offer.response !== 'pending') return;
    inFlight.current = true;
    setSaving(true);
    setError(false);
    try {
      const saved = await trialLunchStorage.respond(assignment.requestReference, offer.id, offer.cookId, response);
      setOffer(saved);
      setConfirming(false);
      onResponse?.();
    } catch {
      setError(true);
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  }

  return (
    <article className="office-panel cook-assignment" aria-labelledby={`dish-${offer.id}`}>
      <div className="cook-card-heading">
        <h2 id={`dish-${offer.id}`}>{language === 'bn' ? BANGLA_DISHES[offer.dish] : offer.dish}</h2>
        <span className="cook-status" data-response={offer.response} role="status">{statuses[offer.response]}</span>
      </div>
      <dl className="office-summary">
        <div><dt>{copy.portions}</dt><dd>{numbers.format(offer.portions)}</dd></div>
        <div><dt>{copy.ready}</dt><dd>{readyBy(assignment, readyTime)}</dd></div>
        <div><dt>{copy.payout}</dt><dd>৳{numbers.format(offer.agreedAmountBdt ?? offer.portions * DEMO_BDT_PER_PORTION)} <span lang="en">BDT</span></dd></div>
        <div><dt>{copy.reference}</dt><dd lang="en">{assignment.requestReference}</dd></div>
      </dl>
      {error && <p className="office-alert" role="alert">{copy.saveError}</p>}
      {offer.response === 'pending' && (
        <div className="cook-response">
          {confirming && <p>{copy.question}</p>}
          <div className="cook-actions">
            {confirming ? (
              <>
                <button className="office-button cook-secondary" type="button" disabled={saving} onClick={() => setConfirming(false)}>{copy.cancel}</button>
                <button className="office-button cook-decline" type="button" disabled={saving} onClick={() => void respond('declined')}>{copy.confirm}</button>
              </>
            ) : (
              <>
                <button className="office-button" type="button" disabled={saving} onClick={() => void respond('accepted')}>{copy.accept}</button>
                <button className="office-button cook-secondary" type="button" disabled={saving} onClick={() => setConfirming(true)}>{copy.decline}</button>
              </>
            )}
          </div>
        </div>
      )}
    </article>
  );
}

function CookAssignments({ cookId, language }: { cookId: string; language: Language }) {
  const [assignments, setAssignments] = useState<CookAssignment[] | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;
    void trialLunchStorage.cookAssignments(cookId).then((result) => {
      if (active) setAssignments(result);
    }, () => {
      if (active) setError(true);
    });
    return () => { active = false; };
  }, [cookId]);

  const copy = COPY[language];
  if (error) return <p className="office-alert" role="alert">{copy.loadError}</p>;
  if (!assignments) return <p role="status">{copy.loading}</p>;
  if (assignments.length === 0) return <p className="office-panel">{copy.empty}</p>;

  return <AssignmentList assignments={assignments} language={language} />;
}

function AssignmentList({ assignments, language, onResponse }: {
  assignments: CookAssignment[];
  language: Language;
  onResponse?: () => void;
}) {
  return (
    <div className="cook-list">
      {assignments.map((assignment) => (
        <AssignmentCard key={assignment.offer.id} assignment={assignment} language={language} onResponse={onResponse} />
      ))}
    </div>
  );
}

function GuidedCookAssignments({ reference, cookId }: { reference: string; cookId: string }) {
  const [request, setRequest] = useState<TrialLunchRequest | null>();
  const [error, setError] = useState(false);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let active = true;
    void (reference ? trialLunchStorage.get(reference) : Promise.resolve(null)).then((saved) => {
      if (active) setRequest(saved);
    }, () => {
      if (active) setError(true);
    });
    return () => { active = false; };
  }, [reference, revision]);

  if (error) return <p className="office-alert" role="alert">{COPY.en.loadError}</p>;
  if (request === undefined) return <p role="status">{COPY.en.loading}</p>;
  const coordinatorHref = officeDemoHref('/coordinator', reference);
  if (!request?.plan) {
    return (
      <section className="office-panel">
        <p>Open an office request in the coordinator dashboard and save its assignments first.</p>
        <a className="office-button office-button-link" href={coordinatorHref}>Open coordinator</a>
      </section>
    );
  }

  const { assignments: offers } = request.plan;
  const assignments = offers.filter((offer) => offer.cookId === cookId).map((offer) => ({
    offer, requestReference: reference, deliveryDate: request.deliveryDate, deliveryWindow: request.deliveryWindow,
  }));
  const pendingHere = assignments.some(({ offer }) => offer.response === 'pending');
  const nextOffer = offers.find((offer) => offer.response === 'pending');
  const cookName = DEMO_COOKS.find((cook) => cook.id === cookId)?.name;
  const needsReassignment = request.status === REASSIGNMENT_STATUS;

  return (
    <>
      <div className="office-intro">
        <h2>{cookName}</h2>
        {pendingHere && <p>Select <strong>Accept</strong> for each dish assigned to this cook.</p>}
      </div>
      <AssignmentList assignments={assignments} language="en" onResponse={() => setRevision((value) => value + 1)} />
      {needsReassignment ? (
        <section className="office-panel office-demo-next">
          <p>One dish needs a replacement cook. Return to the coordinator to make a backup offer.</p>
          <a className="office-button office-button-link" href={coordinatorHref}>Back to coordinator</a>
        </section>
      ) : !pendingHere && (
        <div className="office-demo-next">
          {nextOffer ? (
            <a className="office-button office-button-link" href={officeDemoHref('/cook/assignments', reference, nextOffer.cookId)}>
              Continue to {nextOffer.cookName}
            </a>
          ) : isFulfillmentStatus(request.status) && (
            <a className="office-button office-button-link" href={officeDemoHref('/fulfillment', reference)}>Open fulfillment</a>
          )}
        </div>
      )}
    </>
  );
}

export function CookAssignmentsPage() {
  const guided = isOfficeDemo();
  const { language: preferredLanguage, chooseLanguage } = useCookLanguage();
  const language = guided ? 'en' : preferredLanguage;
  const [cookId, setCookId] = useState(() => {
    const id = new URLSearchParams(window.location.search).get('cook');
    return DEMO_COOKS.find((cook) => cook.id === id)?.id ?? DEMO_COOKS[0].id;
  });
  const copy = COPY[language];

  useEffect(() => {
    const root = document.documentElement;
    const previousLanguage = root.lang;
    const previousTitle = document.title;
    root.lang = language;
    document.title = `${COPY[language].heading} | Meet_My_Ammu`;
    return () => {
      root.lang = previousLanguage;
      document.title = previousTitle;
    };
  }, [language]);

  return (
    <div className="office-page cook-page" lang={language}>
      <header className="office-header">
        <div className="office-shell">
          <a className="wordmark" href="/" lang="en">Meet_My_Ammu</a>
          <a className="office-back" href="/">{copy.back}</a>
        </div>
      </header>

      <main className="office-shell office-main">
        <div className="office-intro">
          <div className="cook-intro-heading">
            <h1>{copy.heading}</h1>
            {!guided && <div className="cook-language" role="group" aria-label={copy.language}>
              {LANGUAGES.map((option) => (
                <button key={option} type="button" lang={option} aria-pressed={option === language}
                  onClick={() => chooseLanguage(option)}>{option === 'en' ? 'English' : 'বাংলা'}</button>
              ))}
            </div>}
          </div>
          <p>{copy.intro}</p>
          {!guided && <span className="office-storage-notice">{copy.mode}</span>}
        </div>

        {guided ? (
          <GuidedCookAssignments reference={new URLSearchParams(window.location.search).get('ref') ?? ''} cookId={cookId} />
        ) : (
          <>
            <div className="office-panel office-field cook-picker">
              <label htmlFor="demoCook">{copy.picker}</label>
              <select id="demoCook" value={cookId} onChange={(event) => {
                const next = event.currentTarget.value;
                const url = new URL(window.location.href);
                url.searchParams.set('cook', next);
                window.history.replaceState(null, '', url);
                setCookId(next);
              }}>
                {DEMO_COOKS.map((cook) => <option value={cook.id} key={cook.id}>{language === 'bn' ? cook.banglaName : cook.name}</option>)}
              </select>
            </div>
            <a className="office-button office-button-link cook-earnings-link" href={`/cook/earnings?cook=${encodeURIComponent(cookId)}`}>
              {language === 'bn' ? 'আয়' : 'Earnings'}
            </a>
            <CookAssignments key={cookId} cookId={cookId} language={language} />
          </>
        )}
      </main>
    </div>
  );
}
