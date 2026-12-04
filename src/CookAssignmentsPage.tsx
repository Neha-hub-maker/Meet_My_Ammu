import { useEffect, useRef, useState } from 'react';
import { DEMO_COOKS } from './coordinatorMatching';
import type { AssignmentOffer, AssignmentResponse } from './coordinatorMatching';
import { trialLunchStorage } from './officeLunchStorage';
import type { CookAssignment } from './officeLunchStorage';
import { LUNCH_WINDOWS } from './trialLunchMenu';
import type { TrialDish } from './trialLunchMenu';
import './cookAssignments.css';

const DISH_LABELS: Record<TrialDish, string> = {
  Rice: 'ভাত', 'Chicken curry': 'মুরগির তরকারি', Dal: 'ডাল', 'Fried vegetables': 'ভাজি',
};
const STATUS_LABELS: Record<AssignmentOffer['response'], string> = {
  pending: 'উত্তরের অপেক্ষায়', accepted: 'গৃহীত', declined: 'প্রত্যাখ্যাত',
};
const DEMO_BDT_PER_PORTION = 25;
const numbers = new Intl.NumberFormat('bn-BD');
const readyTime = new Intl.DateTimeFormat('bn-BD', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Dhaka',
});
const [early, midday, late] = LUNCH_WINDOWS;
const READY_BY: Record<string, string> = { [early]: '12:00', [midday]: '12:30', [late]: '13:00' };

function readyBy({ deliveryDate, deliveryWindow }: CookAssignment) {
  const clock = READY_BY[deliveryWindow];
  const date = new Date(`${deliveryDate}T${clock}:00+06:00`);
  return clock && Number.isFinite(date.getTime()) ? readyTime.format(date) : `${deliveryDate} · ${deliveryWindow}`;
}

function AssignmentCard({ assignment, cookId }: { assignment: CookAssignment; cookId: string }) {
  const [offer, setOffer] = useState(assignment.offer);
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);
  const inFlight = useRef(false);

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
        <h2 id={`dish-${offer.id}`}>{DISH_LABELS[offer.dish]}</h2>
        <span className="cook-status" data-response={offer.response} role="status">{STATUS_LABELS[offer.response]}</span>
      </div>
      <dl className="office-summary">
        <div><dt>পরিবেশনের সংখ্যা</dt><dd>{numbers.format(offer.portions)}</dd></div>
        <div><dt>প্রস্তুত রাখার শেষ সময় (ঢাকা)</dt><dd>{readyBy(assignment)}</dd></div>
        <div><dt>ডেমো পারিশ্রমিক</dt><dd>৳{numbers.format(offer.portions * DEMO_BDT_PER_PORTION)} <span lang="en">BDT</span></dd></div>
        <div><dt>অনুরোধ নম্বর</dt><dd lang="en">{assignment.requestReference}</dd></div>
      </dl>
      {error && <p className="office-alert" role="alert">উত্তর সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।</p>}
      {offer.response === 'pending' && (
        <div className="cook-response">
          {confirming && <p>এই কাজটি প্রত্যাখ্যান করবেন?</p>}
          <div className="cook-actions">
            {confirming ? (
              <>
                <button className="office-button cook-secondary" type="button" disabled={saving} onClick={() => setConfirming(false)}>বাতিল করুন</button>
                <button className="office-button cook-decline" type="button" disabled={saving} onClick={() => void respond('declined')}>প্রত্যাখ্যান নিশ্চিত করুন</button>
              </>
            ) : (
              <>
                <button className="office-button" type="button" disabled={saving} onClick={() => void respond('accepted')}>গ্রহণ করুন</button>
                <button className="office-button cook-secondary" type="button" disabled={saving} onClick={() => setConfirming(true)}>প্রত্যাখ্যান করুন</button>
              </>
            )}
          </div>
        </div>
      )}
    </article>
  );
}

function CookAssignments({ cookId }: { cookId: string }) {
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

  if (error) return <p className="office-alert" role="alert">কাজের তালিকা লোড করা যায়নি। পেজটি আবার খুলুন।</p>;
  if (!assignments) return <p role="status">কাজের তালিকা লোড হচ্ছে…</p>;
  if (assignments.length === 0) return <p className="office-panel">এই রাঁধুনির জন্য এখনো কোনো কাজ বরাদ্দ হয়নি।</p>;

  return (
    <div className="cook-list">
      {assignments.map((assignment) => <AssignmentCard key={assignment.offer.id} assignment={assignment} cookId={cookId} />)}
    </div>
  );
}

export function CookAssignmentsPage() {
  const [cookId, setCookId] = useState(() => {
    const id = new URLSearchParams(window.location.search).get('cook');
    return DEMO_COOKS.find((cook) => cook.id === id)?.id ?? DEMO_COOKS[0].id;
  });

  return (
    <div className="office-page cook-page" lang="bn">
      <header className="office-header" lang="en">
        <div className="office-shell">
          <a className="wordmark" href="/">Meet_My_Ammu</a>
          <a className="office-back" href="/">Back to home</a>
        </div>
      </header>

      <main className="office-shell office-main">
        <div className="office-intro">
          <h1>রান্নার কাজ</h1>
          <p>বরাদ্দ করা পদ ও সময় দেখে আপনার উত্তর দিন।</p>
          <span className="office-storage-notice">কাল্পনিক ডেমো · শুধু এই ব্রাউজারে</span>
        </div>

        <div className="office-panel office-field cook-picker">
          <label htmlFor="demoCook">ডেমো রাঁধুনি বেছে নিন</label>
          <select id="demoCook" value={cookId} onChange={(event) => {
            const next = event.currentTarget.value;
            const url = new URL(window.location.href);
            url.searchParams.set('cook', next);
            window.history.replaceState(null, '', url);
            setCookId(next);
          }}>
            {DEMO_COOKS.map((cook) => <option value={cook.id} key={cook.id}>{cook.banglaName}</option>)}
          </select>
        </div>
        <CookAssignments key={cookId} cookId={cookId} />
      </main>
    </div>
  );
}
