import { ASSIGNMENT_CREATED } from '../src/assignmentEvents';
import type { AssignmentCreatedEvent } from '../src/assignmentEvents';
import { assignmentReadyBy, LUNCH_TIME_ZONE, LUNCH_WINDOWS, TRIAL_DISHES } from '../src/trialLunchMenu';

const PAYLOAD_FIELDS: (keyof AssignmentCreatedEvent)[] = [
  'type', 'eventId', 'assignmentId', 'dish', 'portions', 'readyBy', 'timeZone',
];
const ASSIGNMENT_ID = /^LUNCH-(?:[0-9A-F]{16}|DEMO):[1-9][0-9]*$/;

function validPayload(input: unknown): input is AssignmentCreatedEvent {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return false;
  if (Object.keys(input).length !== PAYLOAD_FIELDS.length
    || !PAYLOAD_FIELDS.every((field) => Object.hasOwn(input, field))) return false;

  const event = input as Record<string, unknown>;
  if (event.type !== ASSIGNMENT_CREATED
    || typeof event.assignmentId !== 'string' || !ASSIGNMENT_ID.test(event.assignmentId)
    || event.eventId !== `${ASSIGNMENT_CREATED}:${event.assignmentId}`
    || !TRIAL_DISHES.some((dish) => dish === event.dish)
    || typeof event.portions !== 'number' || !Number.isSafeInteger(event.portions) || event.portions <= 0
    || event.timeZone !== LUNCH_TIME_ZONE || typeof event.readyBy !== 'string') return false;

  const date = event.readyBy.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const midnight = new Date(`${date}T00:00:00Z`);
  return Number.isFinite(midnight.getTime())
    && midnight.toISOString().slice(0, 10) === date
    && LUNCH_WINDOWS.some((window) => assignmentReadyBy(date, window) === event.readyBy);
}

function webhookDestination(configuredUrl: string) {
  try {
    const url = new URL(configuredUrl);
    const localReceiver = url.protocol === 'http:' && url.hostname === '127.0.0.1';
    if ((url.protocol === 'https:' || localReceiver) && !url.username && !url.password && !url.hash) {
      return url;
    }
  } catch {
    // Keep the configured URL out of diagnostics.
  }
  return null;
}

export async function relayAssignmentEvent(input: unknown, configuredUrl: string | undefined) {
  if (!validPayload(input)) return 'invalid-payload';
  if (!configuredUrl) return 'missing-webhook';
  const destination = webhookDestination(configuredUrl);
  if (!destination) return 'invalid-webhook';

  try {
    const response = await fetch(destination, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': input.eventId },
      body: JSON.stringify(input, PAYLOAD_FIELDS),
      redirect: 'manual',
      signal: AbortSignal.timeout(15_000),
    });
    void response.body?.cancel().catch(() => {});
    return response.ok ? 'acknowledged' : 'upstream-failed';
  } catch {
    return 'upstream-failed';
  }
}
