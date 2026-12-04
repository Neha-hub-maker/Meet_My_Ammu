import type { FulfillmentOrder } from './fulfillment';
import './fulfillment.css';

const timestamp = new Intl.DateTimeFormat('en-GB', {
  dateStyle: 'medium', timeStyle: 'medium', timeZone: 'Asia/Dhaka',
});

export function FulfillmentTimeline({ order }: { order: FulfillmentOrder }) {
  const entries = order.events.map((event) => {
    if (event.type === 'pack') {
      return {
        label: event.boxCount === order.mealCount ? `Packed · ${event.boxCount} boxes` : `Count reported · ${event.boxCount} boxes`,
        at: event.at,
      };
    }
    return { label: event.type === 'pickup' ? 'Picked up' : 'Delivered', at: event.at };
  });
  if (order.confirmedAt) entries.unshift({ label: 'Confirmed', at: order.confirmedAt });

  return (
    <div className="fulfillment-history">
      <h3>Handoff history</h3>
      <ol>
        {entries.map(({ label, at }, index) => (
          <li key={`${label}:${at}:${index}`}>
            <strong>{label}</strong>
            <time dateTime={at}>{timestamp.format(new Date(at))} (Dhaka)</time>
          </li>
        ))}
      </ol>
    </div>
  );
}
