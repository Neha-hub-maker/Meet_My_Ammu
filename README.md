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

The event stays in the current tab and the demo costs ৳0. A future Make integration
can relay the payload from a protected server endpoint that holds the webhook URL
in a server-side secret. Use `eventId` as the deduplication key.
