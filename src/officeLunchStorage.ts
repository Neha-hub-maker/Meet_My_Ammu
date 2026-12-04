import { publishNewAssignmentEvents } from './assignmentEvents';
import { DEMO_BDT_PER_PORTION, findBackup, proposePlan } from './coordinatorMatching';
import type { AssignmentOffer, AssignmentResponse, CookMatch, DishAssignment, ProposedPlan, RecordedPlan } from './coordinatorMatching';
import { advanceFulfillment, CONFIRMED_STATUS, DELIVERED_STATUS, isFulfillmentStatus, PICKED_UP_STATUS, readFulfillment } from './fulfillment';
import type { FulfillmentAction, FulfillmentEvent, FulfillmentOrder, FulfillmentStatus } from './fulfillment';
import { TRIAL_DISHES, TRIAL_MENU } from './trialLunchMenu';
import type { TrialDish } from './trialLunchMenu';

export const DEMO_PRICE_PER_MEAL = 180;
export const REVIEW_STATUS = 'Awaiting coordinator review';
export const ACCEPTANCE_STATUS = 'Awaiting cook acceptance';
export const REASSIGNMENT_STATUS = 'Needs reassignment';
export { CONFIRMED_STATUS } from './fulfillment';

export interface TrialLunchInput {
  officeName: string;
  serviceArea: string;
  contactName: string;
  workEmail: string;
  deliveryDate: string;
  deliveryWindow: string;
  mealCount: number;
  deliveryNotes: string;
}

export interface TrialLunchReceipt {
  reference: string;
  savedAt: string;
  quotedTotal: number;
  status: typeof REVIEW_STATUS | typeof ACCEPTANCE_STATUS | typeof REASSIGNMENT_STATUS | FulfillmentStatus;
}

export interface TrialLunchRequest extends TrialLunchInput, TrialLunchReceipt {
  menu: string;
  pricePerMeal: number;
  plan?: RecordedPlan;
  fulfillment?: FulfillmentEvent[];
}

export interface CookAssignment {
  requestReference: string;
  deliveryDate: string;
  deliveryWindow: string;
  offer: AssignmentOffer;
}

export interface CookEarning {
  id: string;
  requestReference: string;
  deliveryDate: string;
  offer: AssignmentOffer;
  amountBdt: number | null;
}

export interface TrialLunchStorage {
  readonly modeLabel: string;
  readonly saveNotice: string;
  latest(): Promise<TrialLunchReceipt | null>;
  get(reference: string): Promise<TrialLunchRequest | null>;
  list(): Promise<TrialLunchRequest[]>;
  save(reference: string, input: TrialLunchInput): Promise<TrialLunchReceipt>;
  saveAssignments(reference: string, proposal: ProposedPlan): Promise<TrialLunchRequest>;
  cookEarnings(cookId: string): Promise<CookEarning[]>;
  cookAssignments(cookId: string): Promise<CookAssignment[]>;
  respond(reference: string, offerId: string, cookId: string, response: AssignmentResponse): Promise<AssignmentOffer>;
  offerBackup(reference: string, dish: TrialDish, cookId: string): Promise<TrialLunchRequest>;
  fulfillmentOrders(): Promise<FulfillmentOrder[]>;
  saveFulfillment(reference: string, action: FulfillmentAction): Promise<FulfillmentOrder>;
}

const PREFIX = 'meet-my-ammu.office-lunch.v1.';

export class AssignmentPlanChangedError extends Error {}

function isMatch(match: Partial<CookMatch> | null | undefined, portions: number) {
  return typeof match?.cookId === 'string' && typeof match.cookName === 'string'
    && typeof match.reason === 'string' && typeof match.availableCapacity === 'number'
    && Number.isSafeInteger(match.availableCapacity) && match.availableCapacity >= portions;
}

function newOffer(reference: string, index: number, assignment: DishAssignment): AssignmentOffer {
  return {
    ...assignment,
    agreedAmountBdt: assignment.portions * DEMO_BDT_PER_PORTION,
    id: `${reference}:${index + 1}`,
    response: 'pending',
  };
}

function orderStatus(plan: RecordedPlan): TrialLunchReceipt['status'] {
  const active = plan.assignments.filter((assignment) => assignment.response !== 'declined');
  if (TRIAL_DISHES.some((dish) => !active.some((assignment) => assignment.dish === dish))) return REASSIGNMENT_STATUS;
  return active.every((assignment) => assignment.response === 'accepted') ? CONFIRMED_STATUS : ACCEPTANCE_STATUS;
}

function readPlan(reference: string, plan: Partial<RecordedPlan> | null | undefined, portions: number) {
  if (!Array.isArray(plan?.assignments) || !plan.assignments.every((assignment) => assignment
    && TRIAL_DISHES.includes(assignment.dish) && assignment.portions === portions && isMatch(assignment, portions))
    || (plan.chickenBackup !== undefined && !isMatch(plan.chickenBackup, portions))) return null;

  // Plans saved before cook responses were introduced had one offer per dish, without IDs or responses.
  const legacy = plan.assignments.length === TRIAL_DISHES.length
    && plan.assignments.every((offer) => offer.id === undefined && offer.response === undefined);
  const assignments = legacy ? plan.assignments.map((offer, index) => ({
    ...offer, id: `${reference}:${index + 1}`, response: 'pending' as const,
  })) : plan.assignments;
  if (!assignments.every((offer) => typeof offer.id === 'string'
    && (offer.response === 'pending' || ((offer.response === 'accepted' || offer.response === 'declined')
      && typeof offer.respondedAt === 'string')))
    || new Set(assignments.map((offer) => offer.id)).size !== assignments.length
    || TRIAL_DISHES.some((dish) => {
      const offers = assignments.filter((offer) => offer.dish === dish);
      return offers.length === 0 || offers.filter((offer) => offer.response !== 'declined').length > 1;
    })) return null;

  return { assignments, chickenBackup: plan.chickenBackup };
}

function readRequest(value: string | null): TrialLunchRequest | null {
  if (!value) return null;
  try {
    const request = JSON.parse(value) as Partial<TrialLunchRequest> | null;
    if (!request || typeof request.reference !== 'string' || typeof request.mealCount !== 'number' || request.mealCount <= 0
      || !Number.isSafeInteger(request.mealCount) || !Number.isSafeInteger(request.quotedTotal)
      || !Number.isSafeInteger(request.pricePerMeal)
      || ![request.savedAt, request.officeName, request.serviceArea, request.contactName,
        request.workEmail, request.deliveryDate, request.deliveryWindow, request.deliveryNotes, request.menu]
        .every((field) => typeof field === 'string')) return null;

    if (request.status === REVIEW_STATUS && request.plan === undefined && request.fulfillment === undefined) {
      return request as TrialLunchRequest;
    }
    const plan = readPlan(request.reference, request.plan, request.mealCount);
    if (plan) {
      const status = orderStatus(plan);
      if (request.fulfillment === undefined) return { ...request, plan, status } as TrialLunchRequest;
      if (status === CONFIRMED_STATUS && Array.isArray(request.fulfillment)) {
        const progress = readFulfillment(request.fulfillment, request.mealCount);
        if (progress) return { ...request, plan, status: progress.status } as TrialLunchRequest;
      }
    }
  } catch {
    // Ignore unreadable demo records when restoring the latest confirmation.
  }
  return null;
}

export function fulfillmentOrder(request: TrialLunchRequest): FulfillmentOrder | null {
  const { reference, mealCount, deliveryDate, deliveryWindow, status } = request;
  if (!isFulfillmentStatus(status)) return null;
  const confirmedAt = request.plan?.assignments.filter((offer) => offer.response === 'accepted')
    .flatMap((offer) => offer.respondedAt && Number.isFinite(Date.parse(offer.respondedAt)) ? [offer.respondedAt] : [])
    .sort().at(-1);
  return { reference, mealCount, deliveryDate, deliveryWindow, status, confirmedAt, events: request.fulfillment ?? [] };
}

function readRequests(storage: Storage) {
  const requests: TrialLunchRequest[] = [];
  for (const key of Object.keys(storage)) {
    if (!key.startsWith(PREFIX)) continue;
    const request = readRequest(storage.getItem(key));
    if (request && key === PREFIX + request.reference) requests.push(request);
  }
  return requests.sort((a, b) => b.savedAt.localeCompare(a.savedAt) || a.reference.localeCompare(b.reference));
}

async function updateRequest(
  reference: string,
  update: (request: TrialLunchRequest, storage: Storage) => TrialLunchRequest,
  afterSave?: (previous: TrialLunchRequest, saved: TrialLunchRequest) => void,
) {
  function write() {
    const storage = window.localStorage;
    const key = PREFIX + reference;
    const request = readRequest(storage.getItem(key));
    if (!request || request.reference !== reference) throw new Error('Request unavailable');
    const updated = update(request, storage);
    if (updated !== request) {
      storage.setItem(key, JSON.stringify(updated));
      afterSave?.(request, updated);
    }
    return updated;
  }

  // Serialize response and capacity updates across tabs where Web Locks is available.
  return navigator.locks ? navigator.locks.request(PREFIX + 'assignments', write) : write();
}

export const trialLunchStorage: TrialLunchStorage = {
  modeLabel: 'Demo storage · This browser only',
  saveNotice: 'Saved on this device for the demo.',

  async latest() {
    return readRequests(window.localStorage)[0] ?? null;
  },

  async get(reference) {
    const request = readRequest(window.localStorage.getItem(PREFIX + reference));
    return request?.reference === reference ? request : null;
  },

  async list() {
    return readRequests(window.localStorage);
  },

  async save(reference, input) {
    const storage = window.localStorage;
    const key = PREFIX + reference;
    const existing = readRequest(storage.getItem(key));
    if (existing) return existing;

    const request: TrialLunchRequest = {
      ...input,
      reference,
      savedAt: new Date().toISOString(),
      menu: TRIAL_MENU,
      pricePerMeal: DEMO_PRICE_PER_MEAL,
      quotedTotal: input.mealCount * DEMO_PRICE_PER_MEAL,
      status: REVIEW_STATUS,
    };
    storage.setItem(key, JSON.stringify(request));
    return request;
  },

  async saveAssignments(reference, proposal) {
    return updateRequest(reference, (request, storage) => {
      if (request.plan) return request;

      const currentPlan = proposePlan(request, readRequests(storage));
      if (currentPlan.shortages.length || JSON.stringify(currentPlan) !== JSON.stringify(proposal)) {
        throw new AssignmentPlanChangedError();
      }

      return {
        ...request,
        status: ACCEPTANCE_STATUS,
        plan: {
          assignments: currentPlan.assignments.map((assignment, index) => newOffer(reference, index, assignment)),
          chickenBackup: currentPlan.chickenBackup,
        },
      };
    }, publishNewAssignmentEvents);
  },

  async cookEarnings(cookId) {
    // A stable projection of saved assignments needs no append or backfill on delivery.
    return readRequests(window.localStorage).filter((request) => request.status === DELIVERED_STATUS)
      .flatMap((request) => (request.plan?.assignments ?? [])
        .filter((offer) => offer.cookId === cookId && offer.response === 'accepted')
        .map((offer) => ({
          id: JSON.stringify([request.reference, offer.id]),
          requestReference: request.reference,
          deliveryDate: request.deliveryDate,
          offer,
          amountBdt: typeof offer.agreedAmountBdt === 'number' && Number.isFinite(offer.agreedAmountBdt)
            && offer.agreedAmountBdt >= 0 ? offer.agreedAmountBdt : null,
        })));
  },

  async cookAssignments(cookId) {
    return readRequests(window.localStorage).flatMap((request) =>
      (request.plan?.assignments ?? []).filter((offer) => offer.cookId === cookId).map((offer) => ({
        requestReference: request.reference,
        deliveryDate: request.deliveryDate,
        deliveryWindow: request.deliveryWindow,
        offer,
      })),
    );
  },

  async respond(reference, offerId, cookId, response) {
    function getOffer(plan: RecordedPlan | undefined) {
      const offer = plan?.assignments.find((assignment) => assignment.id === offerId && assignment.cookId === cookId);
      if (!offer) throw new Error('Assignment unavailable');
      return offer;
    }
    const updated = await updateRequest(reference, (request) => {
      const existing = getOffer(request.plan);
      if (existing.response !== 'pending' || !request.plan) return request;
      const offer: AssignmentOffer = { ...existing, response, respondedAt: new Date().toISOString() };
      const plan = { ...request.plan, assignments: request.plan.assignments.map((item) => item.id === offerId ? offer : item) };
      return { ...request, plan, status: orderStatus(plan) };
    });
    return getOffer(updated.plan);
  },

  async offerBackup(reference, dish, cookId) {
    return updateRequest(reference, (request, storage) => {
      if (!request.plan) throw new Error('Plan unavailable');
      const active = request.plan.assignments.find((offer) => offer.dish === dish && offer.response !== 'declined');
      if (active?.cookId === cookId) return request;
      const backup = findBackup(request, readRequests(storage), dish);
      if (backup?.cookId !== cookId) throw new AssignmentPlanChangedError();

      const plan = {
        ...request.plan,
        assignments: [...request.plan.assignments, newOffer(reference, request.plan.assignments.length, backup)],
      };
      return { ...request, plan, status: orderStatus(plan) };
    }, publishNewAssignmentEvents);
  },

  async fulfillmentOrders() {
    return readRequests(window.localStorage).flatMap((request) => {
      const order = fulfillmentOrder(request);
      return order ? [order] : [];
    });
  },

  async saveFulfillment(reference, action) {
    const saved = await updateRequest(reference, (request) => {
      const order = fulfillmentOrder(request);
      const progress = order && readFulfillment(order.events, order.mealCount);
      if (!order || !progress) throw new Error('This order is not ready for fulfillment.');

      const { status, boxCount } = progress;
      if ((action.type === 'pack' && action.boxCount === boxCount)
        || (action.type === 'pickup' && (status === PICKED_UP_STATUS || status === DELIVERED_STATUS))
        || (action.type === 'deliver' && status === DELIVERED_STATUS)) return request;

      const next = advanceFulfillment(progress, action, order.mealCount);
      if (!next) throw new Error('This action is unavailable at the current handoff stage.');
      return {
        ...request, status: next.status,
        fulfillment: [...order.events, { ...action, at: new Date().toISOString() }],
      };
    });
    const order = fulfillmentOrder(saved);
    if (!order) throw new Error('Order unavailable');
    return order;
  },
};
