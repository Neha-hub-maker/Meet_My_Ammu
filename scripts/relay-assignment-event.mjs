import { createServer } from 'vite';

const messages = {
  'invalid-payload': 'Invalid assignment.created payload.',
  'missing-webhook': 'Set MAKE_ASSIGNMENT_WEBHOOK_URL in the relay process environment.',
  'invalid-webhook': 'Configure an HTTPS webhook URL or a local loopback receiver.',
  'upstream-failed': 'Webhook did not acknowledge the event. Retry with the same payload and eventId.',
};

async function readPayload() {
  const chunks = [];
  let bytes = 0;
  for await (const chunk of process.stdin) {
    bytes += chunk.length;
    if (bytes > 4096) throw new Error('Payload too large');
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

async function run() {
  let payload;
  try {
    payload = await readPayload();
  } catch {
    console.error('Expected one assignment.created JSON payload of at most 4 KiB on stdin.');
    process.exitCode = 1;
    return;
  }

  const loader = await createServer({
    configFile: false,
    logLevel: 'silent',
    cacheDir: 'node_modules/.vite-assignment-relay',
    server: { middlewareMode: true, ws: false, watch: null },
  });
  try {
    const { relayAssignmentEvent } = await loader.ssrLoadModule('/server/makeAssignmentRelay.ts');
    const result = await relayAssignmentEvent(payload, process.env.MAKE_ASSIGNMENT_WEBHOOK_URL);
    if (result === 'acknowledged') {
      console.log('Webhook acknowledged the assignment event.');
    } else {
      console.error(messages[result]);
      process.exitCode = 1;
    }
  } finally {
    await loader.close();
  }
}

try {
  await run();
} catch {
  console.error('The local assignment relay could not run.');
  process.exitCode = 1;
}
