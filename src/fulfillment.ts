export const CONFIRMED_STATUS = 'Confirmed';
export const PACKED_STATUS = 'Packed';
export const PICKED_UP_STATUS = 'Picked up';
export const DELIVERED_STATUS = 'Delivered';
export const DEMO_PICKUP_POINT = 'Mirpur 10 Demo Packing Hub';

export type FulfillmentStatus = typeof CONFIRMED_STATUS | typeof PACKED_STATUS
  | typeof PICKED_UP_STATUS | typeof DELIVERED_STATUS;

export type FulfillmentAction = { type: 'pack'; boxCount: number } | { type: 'pickup' } | { type: 'deliver' };
export type FulfillmentEvent = FulfillmentAction & { at: string };

export interface FulfillmentOrder {
  reference: string;
  mealCount: number;
  deliveryDate: string;
  deliveryWindow: string;
  confirmedAt: string | undefined;
  status: FulfillmentStatus;
  events: FulfillmentEvent[];
}

interface FulfillmentProgress {
  status: FulfillmentStatus;
  boxCount: number | null;
}

export function isFulfillmentStatus(status: string): status is FulfillmentStatus {
  return status === CONFIRMED_STATUS || status === PACKED_STATUS
    || status === PICKED_UP_STATUS || status === DELIVERED_STATUS;
}

export function advanceFulfillment(progress: FulfillmentProgress, action: FulfillmentAction, meals: number): FulfillmentProgress | null {
  switch (action.type) {
    case 'pack':
      if (progress.status !== CONFIRMED_STATUS || !Number.isSafeInteger(action.boxCount) || action.boxCount < 0) return null;
      return { status: action.boxCount === meals ? PACKED_STATUS : CONFIRMED_STATUS, boxCount: action.boxCount };
    case 'pickup':
      return progress.status === PACKED_STATUS ? { ...progress, status: PICKED_UP_STATUS } : null;
    case 'deliver':
      return progress.status === PICKED_UP_STATUS ? { ...progress, status: DELIVERED_STATUS } : null;
  }
  return null;
}

export function readFulfillment(events: readonly FulfillmentEvent[], meals: number) {
  let progress: FulfillmentProgress = { status: CONFIRMED_STATUS, boxCount: null };
  for (const event of events) {
    if (!event || typeof event.at !== 'string' || !Number.isFinite(Date.parse(event.at))) return null;
    const next = advanceFulfillment(progress, event, meals);
    if (!next) return null;
    progress = next;
  }
  return progress;
}

export function countIssue(order: FulfillmentOrder) {
  const last = order.events.at(-1);
  return order.status === CONFIRMED_STATUS && last?.type === 'pack'
    ? `Count issue: ${last.boxCount} boxes recorded for ${order.mealCount} meals. Pickup is blocked.`
    : null;
}
