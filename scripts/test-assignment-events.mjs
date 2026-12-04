import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer as createHttpServer } from 'node:http';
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

async function callLocalRelay(payload, url) {
  const relay = spawn(process.execPath, ['scripts/relay-assignment-event.mjs'], {
    env: { ...process.env, MAKE_ASSIGNMENT_WEBHOOK_URL: url },
    stdio: ['pipe', 'pipe', 'pipe'],
  });
  let output = '';
  relay.stdout.on('data', (chunk) => { output += chunk; });
  relay.stderr.on('data', (chunk) => { output += chunk; });
  relay.stdin.end(JSON.stringify(payload));
  const [status] = await once(relay, 'close');
  return { status, output };
}

async function checkLocalRelay(event, checkSavedPlan, relayAssignmentEvent) {
  const received = [];
  const receiver = createHttpServer(async (request, response) => {
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    received.push({
      method: request.method,
      contentType: request.headers['content-type'],
      idempotencyKey: request.headers['idempotency-key'],
      body: JSON.parse(Buffer.concat(chunks).toString()),
    });
    response.writeHead(received.length === 1 ? 503 : 200);
    response.end('fictional acknowledgement body');
  });

  receiver.listen(0, '127.0.0.1');
  await once(receiver, 'listening');
  const url = `http://127.0.0.1:${receiver.address().port}/fictional-webhook-token`;
  try {
    assert.equal(await relayAssignmentEvent({ ...event, workEmail: 'buyer@example.test' }, url), 'invalid-payload');
    assert.equal(await relayAssignmentEvent({ ...event, eventId: 'wrong-id' }, url), 'invalid-payload');
    assert.equal(await relayAssignmentEvent({ ...event, readyBy: '2026-02-30T12:30:00+06:00' }, url), 'invalid-payload');
    assert.equal(await relayAssignmentEvent(event, undefined), 'missing-webhook');
    assert.equal(await relayAssignmentEvent(event, 'http://example.test'), 'invalid-webhook');
    assert.equal(received.length, 0);

    const failed = await callLocalRelay(event, url);
    assert.equal(failed.status, 1);
    assert.match(failed.output, /Retry with the same payload and eventId/);
    await checkSavedPlan();

    const retried = await callLocalRelay(event, url);
    assert.equal(retried.status, 0);
    assert.match(retried.output, /Webhook acknowledged/);
    await checkSavedPlan();
    assert.equal(received.length, 2);
    assert.deepEqual(received[0], {
      method: 'POST',
      contentType: 'application/json',
      idempotencyKey: event.eventId,
      body: event,
    });
    assert.deepEqual(received[1], received[0]);
    assert.ok(!/fictional-webhook-token|fictional acknowledgement body/.test(failed.output + retried.output));
    console.log('Local relay checks passed (rejected invalid payloads, 503, retry with the same event ID, 200).');
  } finally {
    await new Promise((resolve, reject) => receiver.close((error) => error ? reject(error) : resolve()));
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
  const { relayAssignmentEvent } = await server.ssrLoadModule('/server/makeAssignmentRelay.ts');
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
  await checkLocalRelay(events[4].detail, async () => {
    assert.deepEqual((await trialLunchStorage.get(reference)).plan, replaced.plan);
  }, relayAssignmentEvent);
  console.log(JSON.stringify(events[4].detail, null, 2));
} finally {
  await server.close();
}
