import assert from 'node:assert/strict';
import { createServer } from 'vite';

class DemoStorage {
  #rejectNextWrite = false;

  getItem(key) {
    return Object.hasOwn(this, key) ? this[key] : null;
  }

  setItem(key, value) {
    if (this.#rejectNextWrite) {
      this.#rejectNextWrite = false;
      throw new Error('Fictional write failure');
    }
    this[key] = value;
  }

  rejectNextWrite() {
    this.#rejectNextWrite = true;
  }
}

const server = await createServer({
  configFile: false,
  cacheDir: 'node_modules/.vite-assignment-events',
  server: { middlewareMode: true, ws: false, watch: null },
});

try {
  const { trialLunchStorage } = await server.ssrLoadModule('/src/officeLunchStorage.ts');
  const { findBackup, proposePlan } = await server.ssrLoadModule('/src/coordinatorMatching.ts');
  const { LUNCH_WINDOWS, SERVICE_AREA } = await server.ssrLoadModule('/src/trialLunchMenu.ts');
  const storage = new DemoStorage();
  globalThis.window = Object.assign(new EventTarget(), { localStorage: storage });
  // Exercise the browser fallback without depending on Node's Web Locks implementation.
  Object.defineProperty(globalThis, 'navigator', { value: {} });

  const reference = 'LUNCH-DEMO';
  const input = {
    officeName: 'Fictional Office',
    contactName: 'Demo Buyer',
    workEmail: 'buyer@example.test',
    deliveryDate: '2026-12-10',
    deliveryWindow: LUNCH_WINDOWS[1],
    mealCount: 50,
    serviceArea: SERVICE_AREA,
    deliveryNotes: 'Fictional request',
  };
  const events = [];
  window.addEventListener('assignment.created', (event) => {
    const requests = Object.values(storage).map((record) => JSON.parse(record));
    const offerWasSaved = requests.some((request) =>
      request.plan?.assignments.some((offer) => offer.id === event.detail.assignmentId),
    );
    events.push({ detail: event.detail, offerWasSaved });
  });

  await trialLunchStorage.save(reference, input);
  const request = await trialLunchStorage.get(reference);
  const proposal = proposePlan(request, await trialLunchStorage.list());
  assert.equal(events.length, 0);

  storage.rejectNextWrite();
  await assert.rejects(trialLunchStorage.saveAssignments(reference, proposal), /Fictional write failure/);
  assert.equal(events.length, 0);

  const [saved] = await Promise.all([
    trialLunchStorage.saveAssignments(reference, proposal),
    trialLunchStorage.saveAssignments(reference, proposal),
  ]);
  assert.deepEqual(events.map(({ detail }) => detail), saved.plan.assignments.map((offer) => ({
    type: 'assignment.created',
    eventId: `assignment.created:${offer.id}`,
    assignmentId: offer.id,
    dish: offer.dish,
    portions: 50,
    readyBy: '2026-12-10T12:30:00+06:00',
    timeZone: 'Asia/Dhaka',
  })));
  assert.equal(events.length, 4);
  assert.ok(events.every(({ offerWasSaved }) => offerWasSaved));

  const chicken = saved.plan.assignments.find((offer) => offer.dish === 'Chicken curry');
  await trialLunchStorage.respond(reference, chicken.id, chicken.cookId, 'declined');
  assert.equal(events.length, 4);

  const declined = await trialLunchStorage.get(reference);
  const backup = findBackup(declined, await trialLunchStorage.list(), chicken.dish);
  assert.ok(backup);
  const replaced = await trialLunchStorage.offerBackup(reference, backup.dish, backup.cookId);
  const replacement = replaced.plan.assignments.at(-1);
  await trialLunchStorage.offerBackup(reference, backup.dish, backup.cookId);
  assert.equal(events.length, 5);
  assert.equal(events[4].detail.assignmentId, replacement.id);
  assert.equal(events[4].detail.eventId, `assignment.created:${replacement.id}`);
  assert.equal(new Set(events.map(({ detail }) => detail.eventId)).size, 5);
  assert.ok(events[4].offerWasSaved);

  const failureReference = 'LUNCH-DEMO-FAILURE';
  await trialLunchStorage.save(failureReference, { ...input, deliveryWindow: LUNCH_WINDOWS[2] });
  const failureRequest = await trialLunchStorage.get(failureReference);
  const failureProposal = proposePlan(failureRequest, await trialLunchStorage.list());
  const dispatch = window.dispatchEvent.bind(window);
  let attempts = 0;
  window.dispatchEvent = (event) => {
    attempts += 1;
    if (attempts === 1) throw new Error('Fictional notification failure');
    return dispatch(event);
  };

  const savedDespiteFailure = await trialLunchStorage.saveAssignments(failureReference, failureProposal);
  assert.equal(savedDespiteFailure.plan.assignments.length, 4);
  assert.deepEqual((await trialLunchStorage.get(failureReference)).plan, savedDespiteFailure.plan);
  assert.equal(attempts, 4);
  assert.equal(events.length, 8);
  assert.ok(events.slice(5).every(({ detail, offerWasSaved }) =>
    offerWasSaved && detail.readyBy === '2026-12-10T13:00:00+06:00'));
  await trialLunchStorage.saveAssignments(failureReference, failureProposal);
  assert.equal(attempts, 4);

  console.log('Assignment event checks passed.');
  console.log(JSON.stringify(events[4].detail, null, 2));
} finally {
  await server.close();
}
