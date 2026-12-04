import { proposePlan } from './coordinatorMatching';
import type { CookMatch, ProposedPlan, SavedPlan } from './coordinatorMatching';
import { TRIAL_DISHES, TRIAL_MENU } from './trialLunchMenu';

export const DEMO_PRICE_PER_MEAL = 180;
export const REVIEW_STATUS = 'Awaiting coordinator review';
export const ACCEPTANCE_STATUS = 'Awaiting cook acceptance';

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
  status: typeof REVIEW_STATUS | typeof ACCEPTANCE_STATUS;
}

export interface TrialLunchRequest extends TrialLunchInput, TrialLunchReceipt {
  menu: string;
  pricePerMeal: number;
  plan?: SavedPlan;
}

export interface TrialLunchStorage {
  readonly modeLabel: string;
  readonly saveNotice: string;
  latest(): Promise<TrialLunchReceipt | null>;
  list(): Promise<TrialLunchRequest[]>;
  save(reference: string, input: TrialLunchInput): Promise<TrialLunchReceipt>;
  saveAssignments(reference: string, proposal: ProposedPlan): Promise<TrialLunchRequest>;
}

const PREFIX = 'meet-my-ammu.office-lunch.v1.';

export class AssignmentPlanChangedError extends Error {}

function isMatch(match: Partial<CookMatch> | null | undefined, portions: number) {
  return typeof match?.cookId === 'string' && typeof match.cookName === 'string'
    && typeof match.reason === 'string' && typeof match.availableCapacity === 'number'
    && Number.isSafeInteger(match.availableCapacity) && match.availableCapacity >= portions;
}

function isCompletePlan(plan: Partial<SavedPlan> | null | undefined, portions: number) {
  return Array.isArray(plan?.assignments) && plan.assignments.length === TRIAL_DISHES.length
    && TRIAL_DISHES.every((dish) => plan.assignments?.some((assignment) => assignment?.dish === dish
      && assignment.portions === portions && isMatch(assignment, portions)))
    && (plan.chickenBackup === undefined || isMatch(plan.chickenBackup, portions));
}

function readRequest(value: string | null): TrialLunchRequest | null {
  if (!value) return null;
  try {
    const request = JSON.parse(value) as Partial<TrialLunchRequest> | null;
    if (!request || typeof request.mealCount !== 'number' || request.mealCount <= 0
      || !Number.isSafeInteger(request.mealCount) || !Number.isSafeInteger(request.quotedTotal)
      || !Number.isSafeInteger(request.pricePerMeal)
      || ![request.reference, request.savedAt, request.officeName, request.serviceArea, request.contactName,
        request.workEmail, request.deliveryDate, request.deliveryWindow, request.deliveryNotes, request.menu]
        .every((field) => typeof field === 'string')) return null;

    if (request.status === REVIEW_STATUS && request.plan === undefined
      || request.status === ACCEPTANCE_STATUS && isCompletePlan(request.plan, request.mealCount)) {
      return request as TrialLunchRequest;
    }
  } catch {
    // Ignore unreadable demo records when restoring the latest confirmation.
  }
  return null;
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

export const trialLunchStorage: TrialLunchStorage = {
  modeLabel: 'Demo storage · This browser only',
  saveNotice: 'Saved on this device for the demo.',

  async latest() {
    return readRequests(window.localStorage)[0] ?? null;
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
    function write() {
      const storage = window.localStorage;
      const key = PREFIX + reference;
      const request = readRequest(storage.getItem(key));
      if (!request || request.reference !== reference) throw new Error('Request unavailable');
      if (request.plan) return request;

      const currentPlan = proposePlan(request, readRequests(storage));
      if (currentPlan.shortages.length || JSON.stringify(currentPlan) !== JSON.stringify(proposal)) {
        throw new AssignmentPlanChangedError();
      }

      const updated: TrialLunchRequest = {
        ...request,
        status: ACCEPTANCE_STATUS,
        plan: { assignments: currentPlan.assignments, chickenBackup: currentPlan.chickenBackup },
      };
      storage.setItem(key, JSON.stringify(updated));
      return updated;
    }

    // Serialize the capacity check and write across tabs where Web Locks is available.
    return navigator.locks ? navigator.locks.request(PREFIX + 'assignments', write) : write();
  },
};
