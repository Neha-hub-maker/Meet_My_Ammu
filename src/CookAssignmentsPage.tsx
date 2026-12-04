import { useEffect, useRef, useState } from 'react';
import { DEMO_COOKS, RESPONSE_LABELS } from './coordinatorMatching';
import type { AssignmentOffer, AssignmentResponse } from './coordinatorMatching';
import { trialLunchStorage } from './officeLunchStorage';
import type { CookAssignment } from './officeLunchStorage';
import { LUNCH_WINDOWS } from './trialLunchMenu';
import './cookAssignments.css';

const BANGLA_DISHES = {
  Rice: 'ভাত', 'Chicken curry': 'মুরগির তরকারি', Dal: 'ডাল', 'Fried vegetables': 'ভাজি',
};
const BANGLA_STATUSES: Record<AssignmentOffer['response'], string> = {
  pending: 'উত্তরের অপেক্ষায়', accepted: 'গৃহীত', declined: 'প্রত্যাখ্যাত',
};
const DEMO_BDT_PER_PORTION = 25;
const LANGUAGE_KEY = 'meet-my-ammu.cook-language';
const LANGUAGES = ['en', 'bn'] as const;
type Language = (typeof LANGUAGES)[number];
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
    readyTime: new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Dhaka' }),
  };
}

const FORMATS = { en: formatters('en-GB'), bn: formatters('bn-BD') };
const [early, midday, late] = LUNCH_WINDOWS;
const READY_BY: Record<string, string> = { [early]: '12:00', [midday]: '12:30', [late]: '13:00' };

function readyBy({ deliveryDate, deliveryWindow }: CookAssignment, formatter: Intl.DateTimeFormat) {
  const clock = READY_BY[deliveryWindow];
  const date = new Date(`${deliveryDate}T${clock}:00+06:00`);
  return clock && Number.isFinite(date.getTime()) ? formatter.format(date) : `${deliveryDate} · ${deliveryWindow}`;
}

function AssignmentCard({ assignment, cookId, language }: { assignment: CookAssignment; cookId: string; language: Language }) {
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
      const saved = await trialLunchStorage.respond(assignment.requestReference, offer.id, cookId, response);
      setOffer(saved);
      setConfirming(false);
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
        <div><dt>{copy.payout}</dt><dd>৳{numbers.format(offer.portions * DEMO_BDT_PER_PORTION)} <span lang="en">BDT</span></dd></div>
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

  return (
    <div className="cook-list">
      {assignments.map((assignment) => (
        <AssignmentCard key={assignment.offer.id} assignment={assignment} cookId={cookId} language={language} />
      ))}
    </div>
  );
}

export function CookAssignmentsPage() {
  const [language, setLanguage] = useState<Language>(() => {
    try { return window.localStorage.getItem(LANGUAGE_KEY) === 'bn' ? 'bn' : 'en'; }
    catch { return 'en'; }
  });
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

  function chooseLanguage(next: Language) {
    setLanguage(next);
    try { window.localStorage.setItem(LANGUAGE_KEY, next); }
    catch { /* Keep the current selection usable when browser storage is unavailable. */ }
  }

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
            <div className="cook-language" role="group" aria-label={copy.language}>
              {LANGUAGES.map((option) => (
                <button key={option} type="button" lang={option} aria-pressed={option === language}
                  onClick={() => chooseLanguage(option)}>{option === 'en' ? 'English' : 'বাংলা'}</button>
              ))}
            </div>
          </div>
          <p>{copy.intro}</p>
          <span className="office-storage-notice">{copy.mode}</span>
        </div>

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
        <CookAssignments key={cookId} cookId={cookId} language={language} />
      </main>
    </div>
  );
}
