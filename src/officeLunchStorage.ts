export const TRIAL_MENU = 'Rice, chicken curry, dal, and fried vegetables';
export const DEMO_PRICE_PER_MEAL = 180;
export const REVIEW_STATUS = 'Awaiting coordinator review';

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
  status: typeof REVIEW_STATUS;
}

interface TrialLunchRequest extends TrialLunchInput, TrialLunchReceipt {
  menu: string;
  pricePerMeal: number;
}

export interface TrialLunchStorage {
  readonly modeLabel: string;
  readonly saveNotice: string;
  latest(): Promise<TrialLunchReceipt | null>;
  save(reference: string, input: TrialLunchInput): Promise<TrialLunchReceipt>;
}

const PREFIX = 'meet-my-ammu.office-lunch.v1.';

function readReceipt(value: string | null): TrialLunchReceipt | null {
  if (!value) return null;
  try {
    const request = JSON.parse(value) as Partial<TrialLunchReceipt> | null;
    if (request?.status === REVIEW_STATUS
      && typeof request.reference === 'string'
      && typeof request.savedAt === 'string'
      && typeof request.quotedTotal === 'number'
      && Number.isSafeInteger(request.quotedTotal)) {
      const { reference, savedAt, quotedTotal, status } = request;
      return { reference, savedAt, quotedTotal, status };
    }
  } catch {
    // Ignore unreadable demo records when restoring the latest confirmation.
  }
  return null;
}

export const trialLunchStorage: TrialLunchStorage = {
  modeLabel: 'Demo storage · This browser only',
  saveNotice: 'Saved on this device for the demo.',

  async latest() {
    const storage = window.localStorage;
    let latest: TrialLunchReceipt | null = null;
    for (const key of Object.keys(storage)) {
      if (!key.startsWith(PREFIX)) continue;
      const request = readReceipt(storage.getItem(key));
      if (request && (!latest || request.savedAt > latest.savedAt)) latest = request;
    }
    return latest;
  },

  async save(reference, input) {
    const storage = window.localStorage;
    const key = PREFIX + reference;
    const existing = readReceipt(storage.getItem(key));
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
};
