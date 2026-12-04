# Meet_My_Ammu

A frontend-only prototype built with React, TypeScript, and Vite.

## Development

Use Node.js 20.19+ on the 20.x release line, or Node.js 22.12 or later, with npm. Run these commands from the repository root.

```sh
npm ci                 # Install dependencies from the lockfile
npm run dev            # Start the development server
npm run type-check     # Check TypeScript
npm run build          # Build for production into dist/
```

## Assignment automation demo

The coordinator's **Save assignments** and replacement offer actions emit an
`assignment.created` event on the current browser window for each newly saved
offer. Read the payload from the event's `detail` property. The payload uses the
cook's ready-by time in Asia/Dhaka and a stable `eventId` based on the assignment ID.

Run `npm run test:assignment-events` to exercise the local flow and print a fictional
replacement event. For a manual check, run this in the coordinator tab's developer
console before saving a fictional offer:

```js
window.addEventListener('assignment.created', (event) => console.log(event.detail));
```

## Local Make relay

The public app emits events in the browser only. Forwarding runs from an operator
terminal and reads the webhook destination from the Node process environment.
`npm run test:assignment-events` saves fictional assignments and exercises the
relay against a local receiver that returns a failure followed by an
acknowledgement. It requires no webhook credentials and costs ৳0.

For a Make smoke test, use a webhook scenario that only acknowledges receipt.
Set `MAKE_ASSIGNMENT_WEBHOOK_URL` securely in the operator process environment.
Save the fictional event's `detail` as JSON and pass it to the relay:

```sh
npm run relay:assignment-event < assignment-event.json
```

The relay prints a generic acknowledgement for a 2xx response. If the call
fails, retry with the same JSON. The relay sends `eventId` in the body and as the
`Idempotency-Key` header. Use that value for deduplication in Make. Saving the
assignment and submitting the event are separate operations.
