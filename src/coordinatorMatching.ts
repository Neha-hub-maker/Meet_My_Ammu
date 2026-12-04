import type { TrialLunchRequest } from './officeLunchStorage';
import { LUNCH_WINDOWS, SERVICE_AREA, TRIAL_DISHES } from './trialLunchMenu';
import type { TrialDish } from './trialLunchMenu';

interface Cook {
  id: string;
  name: string;
  banglaName: string;
  area: string;
  approvedDishes: readonly TrialDish[];
  // Capacity for each recurring lunch window. A missing window means unavailable.
  capacity: Partial<Record<(typeof LUNCH_WINDOWS)[number], number>>;
}

const [early, midday, late] = LUNCH_WINDOWS;
export const DEMO_COOKS: readonly Cook[] = [
  {
    id: 'asha', name: 'Asha Rahman', banglaName: 'আশা রহমান', area: SERVICE_AREA, approvedDishes: ['Rice', 'Dal'],
    capacity: { [early]: 112, [midday]: 104, [late]: 96 },
  },
  {
    id: 'farah', name: 'Farah Sultana', banglaName: 'ফারাহ সুলতানা', area: SERVICE_AREA, approvedDishes: ['Dal'],
    capacity: { [early]: 52, [late]: 55 },
  },
  {
    id: 'mina', name: 'Mina Akter', banglaName: 'মিনা আক্তার', area: SERVICE_AREA, approvedDishes: ['Chicken curry'],
    capacity: { [early]: 90, [midday]: 78, [late]: 70 },
  },
  {
    id: 'rima', name: 'Rima Das', banglaName: 'রিমা দাস', area: SERVICE_AREA, approvedDishes: ['Chicken curry'],
    capacity: { [early]: 68, [midday]: 64, [late]: 56 },
  },
  {
    id: 'tania', name: 'Tania Karim', banglaName: 'তানিয়া করিম', area: SERVICE_AREA, approvedDishes: ['Rice', 'Fried vegetables'],
    capacity: { [early]: 75, [midday]: 70, [late]: 65 },
  },
];

export interface CookMatch {
  cookId: string;
  cookName: string;
  availableCapacity: number;
  reason: string;
}

export const DEMO_BDT_PER_PORTION = 25;

export interface DishAssignment extends CookMatch {
  agreedAmountBdt?: number;
  dish: TrialDish;
  portions: number;
}

export interface SavedPlan {
  assignments: DishAssignment[];
  chickenBackup?: CookMatch;
}

export type AssignmentResponse = 'accepted' | 'declined';

export interface AssignmentOffer extends DishAssignment {
  id: string;
  response: 'pending' | AssignmentResponse;
  respondedAt?: string;
}

export interface RecordedPlan extends SavedPlan {
  assignments: AssignmentOffer[];
}

export const RESPONSE_LABELS: Record<AssignmentOffer['response'], string> = {
  pending: 'Awaiting response', accepted: 'Accepted', declined: 'Declined',
};

export interface ProposedPlan extends SavedPlan {
  shortages: { dish: TrialDish; unmetPortions: number; bestCapacity: number }[];
}

function slotCapacity(request: TrialLunchRequest, requests: readonly TrialLunchRequest[]) {
  const slot = LUNCH_WINDOWS.find((window) => window === request.deliveryWindow);
  const team = DEMO_COOKS.filter((cook) => cook.area === request.serviceArea);
  const remaining = new Map(team.map((cook) => [cook.id, slot ? (cook.capacity[slot] ?? 0) : 0]));
  const portions = request.mealCount;

  for (const other of requests) {
    if (other.serviceArea !== request.serviceArea || other.deliveryDate !== request.deliveryDate
      || other.deliveryWindow !== request.deliveryWindow) continue;
    for (const assignment of other.plan?.assignments ?? []) {
      if (assignment.response !== 'declined') {
        remaining.set(assignment.cookId, Math.max(0, (remaining.get(assignment.cookId) ?? 0) - assignment.portions));
      }
    }
  }

  function capacity(cook: Cook) {
    return remaining.get(cook.id) ?? 0;
  }

  function rankedCooks(dish: TrialDish) {
    return team.filter((cook) => cook.approvedDishes.includes(dish) && capacity(cook) >= portions)
      .sort((a, b) => capacity(b) - capacity(a) || a.id.localeCompare(b.id, 'en'));
  }

  function match(cook: Cook, dish: TrialDish): CookMatch {
    return {
      cookId: cook.id,
      cookName: cook.name,
      availableCapacity: capacity(cook),
      reason: `Serves ${cook.area}, is approved for ${dish.toLowerCase()}, and has enough capacity in this window.`,
    };
  }

  return { team, remaining, capacity, rankedCooks, match };
}

export function findBackup(request: TrialLunchRequest, requests: readonly TrialLunchRequest[], dish: TrialDish) {
  const offers = request.plan?.assignments.filter((assignment) => assignment.dish === dish) ?? [];
  if (offers.length === 0 || offers.some((assignment) => assignment.response !== 'declined')) return undefined;

  const otherRequests = requests.filter((other) => other.reference !== request.reference);
  const { rankedCooks, match } = slotCapacity(request, [...otherRequests, request]);
  const backup = rankedCooks(dish).find((cook) => !offers.some((offer) => offer.cookId === cook.id));
  return backup ? { dish, portions: request.mealCount, ...match(backup, dish) } : undefined;
}

export function proposePlan(request: TrialLunchRequest, requests: readonly TrialLunchRequest[]): ProposedPlan {
  const { team, remaining, capacity, rankedCooks, match } = slotCapacity(
    request, requests.filter((other) => other.reference !== request.reference),
  );
  const portions = request.mealCount;
  let best: DishAssignment[] = [];
  const current: DishAssignment[] = [];

  // Try alternate cooks before declaring a shortage when dishes share the same capacity.
  function search(index: number): boolean {
    const dish = TRIAL_DISHES[index];
    if (!dish) {
      if (current.length > best.length) best = [...current];
      return best.length === TRIAL_DISHES.length;
    }

    for (const cook of rankedCooks(dish)) {
      const availableCapacity = capacity(cook);
      current.push({ dish, portions, ...match(cook, dish) });
      remaining.set(cook.id, availableCapacity - portions);
      const complete = search(index + 1);
      remaining.set(cook.id, availableCapacity);
      current.pop();
      if (complete) return true;
    }
    return search(index + 1);
  }

  search(0);
  for (const assignment of best) {
    remaining.set(assignment.cookId, (remaining.get(assignment.cookId) ?? 0) - portions);
  }

  const shortages = TRIAL_DISHES.filter((dish) => !best.some((assignment) => assignment.dish === dish))
    .map((dish) => ({
      dish,
      unmetPortions: portions,
      bestCapacity: Math.max(0, ...team.filter((cook) => cook.approvedDishes.includes(dish)).map(capacity)),
    }));
  const chicken = best.find((assignment) => assignment.dish === 'Chicken curry');
  const backup = chicken && rankedCooks('Chicken curry').find((cook) => cook.id !== chicken.cookId);

  return {
    assignments: best,
    shortages,
    chickenBackup: backup ? match(backup, 'Chicken curry') : undefined,
  };
}
