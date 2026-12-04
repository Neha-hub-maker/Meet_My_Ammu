import { useEffect, useState } from 'react';
import { DEMO_COOKS } from './coordinatorMatching';
import { BANGLA_DISHES, LANGUAGES, useCookLanguage } from './cookLanguage';
import type { Language } from './cookLanguage';
import { trialLunchStorage } from './officeLunchStorage';
import type { CookEarning } from './officeLunchStorage';
import './cookAssignments.css';

const COPY = {
  en: {
    heading: 'Cook earnings', back: 'Assignments', language: 'Language',
    intro: 'Earnings appear after the office confirms delivery.',
    mode: 'Fictional demo · This browser only · ৳0 paid',
    picker: 'Choose a cook (simulated)', portions: 'Portions', amount: 'Agreed amount',
    reference: 'Order reference', date: 'Delivery date', pending: 'Pending payout · Demo',
    review: 'Amount missing · Needs review', missing: 'The agreed amount is missing. Ask the coordinator to review this assignment.',
    loading: 'Loading earnings…', empty: 'No delivered assignments for this cook yet.',
    error: 'Earnings couldn’t be loaded. Refresh to try again.',
  },
  bn: {
    heading: 'রাঁধুনির আয়', back: 'রান্নার কাজ', language: 'ভাষা',
    intro: 'অফিস ডেলিভারি পাওয়ার বিষয়টি নিশ্চিত করলে আয় দেখা যাবে।',
    mode: 'কাল্পনিক ডেমো · শুধু এই ব্রাউজারে · পরিশোধিত ৳০',
    picker: 'রাঁধুনি বেছে নিন (সিমুলেশন)', portions: 'পরিবেশনের সংখ্যা', amount: 'সম্মত পারিশ্রমিক',
    reference: 'অর্ডার নম্বর', date: 'ডেলিভারির তারিখ', pending: 'পারিশ্রমিকের অপেক্ষায় · ডেমো',
    review: 'পারিশ্রমিক অনুপস্থিত · পর্যালোচনা প্রয়োজন', missing: 'সম্মত পারিশ্রমিক সংরক্ষিত নেই। সমন্বয়কারীকে কাজটি পর্যালোচনা করতে বলুন।',
    loading: 'আয় লোড হচ্ছে…', empty: 'এই রাঁধুনির কোনো কাজের ডেলিভারি এখনো নিশ্চিত হয়নি।',
    error: 'আয় লোড করা যায়নি। পেজটি আবার খুলুন।',
  },
};

function EarningsList({ cookId, language }: { cookId: string; language: Language }) {
  const [entries, setEntries] = useState<CookEarning[] | null>(null);
  const [error, setError] = useState(false);
  const copy = COPY[language];
  const numbers = new Intl.NumberFormat(language === 'bn' ? 'bn-BD' : 'en-BD');
  const dates = new Intl.DateTimeFormat(language === 'bn' ? 'bn-BD' : 'en-BD', {
    dateStyle: 'long', timeZone: 'UTC',
  });

  useEffect(() => {
    let active = true;
    let revision = 0;
    function load() {
      const current = ++revision;
      void trialLunchStorage.cookEarnings(cookId).then((saved) => {
        if (active && current === revision) {
          setEntries(saved);
          setError(false);
        }
      }, () => {
        if (active && current === revision) setError(true);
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
  }, [cookId]);

  if (error) return <p className="office-alert" role="alert">{copy.error}</p>;
  if (!entries) return <p role="status">{copy.loading}</p>;
  if (entries.length === 0) return <p className="office-panel" role="status">{copy.empty}</p>;

  return (
    <div className="cook-list">
      {entries.map((entry) => {
        const date = new Date(`${entry.deliveryDate}T00:00:00Z`);
        return (
          <article className="office-panel cook-assignment" key={entry.id}>
            <div className="cook-card-heading">
              <h2>{language === 'bn' ? BANGLA_DISHES[entry.offer.dish] : entry.offer.dish}</h2>
              <span className="cook-status">{entry.amountBdt === null ? copy.review : copy.pending}</span>
            </div>
            <dl className="office-summary">
              <div><dt>{copy.portions}</dt><dd>{numbers.format(entry.offer.portions)}</dd></div>
              <div><dt>{copy.amount}</dt><dd>{entry.amountBdt === null ? '—' : <>৳{numbers.format(entry.amountBdt)} <span lang="en">BDT</span></>}</dd></div>
              <div><dt>{copy.date}</dt><dd>{Number.isFinite(date.getTime()) ? dates.format(date) : entry.deliveryDate}</dd></div>
              <div><dt>{copy.reference}</dt><dd lang="en">{entry.requestReference}</dd></div>
            </dl>
            {entry.amountBdt === null && <p className="office-alert">{copy.missing}</p>}
          </article>
        );
      })}
    </div>
  );
}

export function CookEarningsPage() {
  const { language, chooseLanguage } = useCookLanguage();
  const [cookId, setCookId] = useState(() => {
    const id = new URLSearchParams(window.location.search).get('cook');
    return DEMO_COOKS.find((cook) => cook.id === id)?.id ?? DEMO_COOKS[0].id;
  });
  const copy = COPY[language];

  useEffect(() => {
    const previousLanguage = document.documentElement.lang;
    const previousTitle = document.title;
    document.documentElement.lang = language;
    document.title = `${COPY[language].heading} | Meet_My_Ammu`;
    return () => {
      document.documentElement.lang = previousLanguage;
      document.title = previousTitle;
    };
  }, [language]);

  return (
    <div className="office-page cook-page" lang={language}>
      <header className="office-header">
        <div className="office-shell">
          <a className="wordmark" href="/" lang="en">Meet_My_Ammu</a>
          <a className="office-back" href={`/cook/assignments?cook=${encodeURIComponent(cookId)}`}>{copy.back}</a>
        </div>
      </header>
      <main className="office-shell office-main">
        <div className="office-intro">
          <div className="cook-intro-heading">
            <h1>{copy.heading}</h1>
            <div className="cook-language" role="group" aria-label={copy.language}>
              {LANGUAGES.map((option) => (
                <button key={option} type="button" lang={option} aria-pressed={language === option}
                  onClick={() => chooseLanguage(option)}>{option === 'en' ? 'English' : 'বাংলা'}</button>
              ))}
            </div>
          </div>
          <p>{copy.intro}</p>
          <span className="office-storage-notice">{copy.mode}</span>
        </div>
        <div className="office-panel office-field cook-picker">
          <label htmlFor="earnings-cook">{copy.picker}</label>
          <select id="earnings-cook" value={cookId} onChange={(event) => {
            const next = event.currentTarget.value;
            const url = new URL(window.location.href);
            url.searchParams.set('cook', next);
            window.history.replaceState(null, '', url);
            setCookId(next);
          }}>
            {DEMO_COOKS.map((cook) => <option key={cook.id} value={cook.id}>{language === 'bn' ? cook.banglaName : cook.name}</option>)}
          </select>
        </div>
        <EarningsList key={cookId} cookId={cookId} language={language} />
      </main>
    </div>
  );
}
