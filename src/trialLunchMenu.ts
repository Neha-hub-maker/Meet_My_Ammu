export const TRIAL_DISHES = ['Rice', 'Chicken curry', 'Dal', 'Fried vegetables'] as const;
export type TrialDish = (typeof TRIAL_DISHES)[number];

export const TRIAL_MENU = new Intl.ListFormat('en').format(
  TRIAL_DISHES.map((dish, index) => index === 0 ? dish : dish.toLowerCase()),
);

export const SERVICE_AREA = 'Mirpur 10';
export const LUNCH_WINDOWS = ['12:00 PM – 12:30 PM', '12:30 PM – 1:00 PM', '1:00 PM – 1:30 PM'] as const;

export const LUNCH_TIME_ZONE = 'Asia/Dhaka';
const READY_BY_CLOCKS = ['12:00', '12:30', '13:00'] as const;

export function assignmentReadyBy(deliveryDate: string, deliveryWindow: string) {
  const clock = READY_BY_CLOCKS[LUNCH_WINDOWS.findIndex((window) => window === deliveryWindow)];
  if (!clock) return null;

  const readyBy = `${deliveryDate}T${clock}:00+06:00`;
  return Number.isFinite(Date.parse(readyBy)) ? readyBy : null;
}
