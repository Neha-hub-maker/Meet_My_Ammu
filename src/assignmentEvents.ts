import type { TrialLunchRequest } from './officeLunchStorage';
import { assignmentReadyBy, LUNCH_TIME_ZONE } from './trialLunchMenu';
import type { TrialDish } from './trialLunchMenu';

const EVENT_TYPE = 'assignment.created';

interface AssignmentCreatedEvent {
  type: typeof EVENT_TYPE;
  eventId: string;
  assignmentId: string;
  dish: TrialDish;
  portions: number;
  readyBy: string;
  timeZone: typeof LUNCH_TIME_ZONE;
}

export function publishNewAssignmentEvents(previous: TrialLunchRequest, saved: TrialLunchRequest) {
  const previousIds = new Set(previous.plan?.assignments.map((offer) => offer.id));
  for (const offer of saved.plan?.assignments ?? []) {
    if (previousIds.has(offer.id)) continue;

    try {
      const readyBy = assignmentReadyBy(saved.deliveryDate, saved.deliveryWindow);
      if (!readyBy) throw new Error('Assignment ready-by time is unavailable');

      const detail: AssignmentCreatedEvent = {
        type: EVENT_TYPE,
        eventId: `${EVENT_TYPE}:${offer.id}`,
        assignmentId: offer.id,
        dish: offer.dish,
        portions: offer.portions,
        readyBy,
        timeZone: LUNCH_TIME_ZONE,
      };
      window.dispatchEvent(new CustomEvent(EVENT_TYPE, { detail }));
    } catch {
      // The assignment write already succeeded. Keep publishing the other offers.
      console.warn('A saved assignment could not publish its local notification event.');
    }
  }
}
