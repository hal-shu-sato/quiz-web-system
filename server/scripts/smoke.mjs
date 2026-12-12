// Plays one quiz round on a running server, as the client would.
import assert from 'node:assert/strict';
import { on } from 'node:events';

import { io } from 'socket.io-client';

const base = process.argv[2] ?? 'http://localhost:4000';

async function api(method, path, body, status) {
  const res = await fetch(`${base}/api${path}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body),
  });
  const json = await res.json();
  assert.equal(
    res.status,
    status,
    `${method} ${path}: ${JSON.stringify(json)}`,
  );
  return json;
}

function connect(namespace, token) {
  return io(base + namespace, {
    extraHeaders: token && { Authorization: `Bearer ${token}` },
    // A shared Manager would send the first socket's token for every namespace.
    forceNew: true,
    reconnection: false,
  });
}

// Buffers from the call, so call it before the action that triggers the event.
async function waitFor(socket, event, match = () => true) {
  const signal = AbortSignal.timeout(5000);
  try {
    for await (const [payload] of on(socket, event, { signal })) {
      if (match(payload)) return payload;
    }
  } catch (cause) {
    throw new Error(`${socket.nsp}: no matching ${event}`, { cause });
  }
}

const code = `smoke-${Date.now()}`;
const { session } = await api(
  'POST',
  '/sessions',
  { title: 'Smoke', code },
  200,
);
const fetched = await api('GET', `/sessions/${session.id}`, undefined, 200);
assert.equal(fetched.code, code);
await api('POST', '/admin/login', { code: 'no-such-session' }, 404);
const admin = await api('POST', '/admin/login', { code }, 200);
const joined = await api('POST', '/join', { code, name: 'Alice' }, 201);
const { reconnectionCode } = joined.participant;
const rejoined = await api('POST', '/login', { code, reconnectionCode }, 200);
assert.equal(rejoined.participant.id, joined.participant.id);

await waitFor(connect('/'), 'connect_error');

const player = connect('/', rejoined.token);
assert.equal(await waitFor(player, 'state:updated'), 'wait');
const host = connect('/admin', admin.token);
const participants = await waitFor(host, 'participants:updated');
assert.deepEqual(
  participants.map((p) => p.name),
  ['Alice'],
);

const asked = waitFor(player, 'question:updated', (q) => q.title === 'Q1');
host.emit('question:create', { title: 'Q1', max_points: 10, type: 'normal' });
const question = await asked;

const opened = waitFor(player, 'state:updated', (state) => state === 'answer');
host.emit('state:update', 'answer');
await opened;

const submitted = waitFor(host, 'answers:updated', (a) => a.length === 1);
player.emit('answer:create', {
  participant_id: joined.participant.id,
  question_id: question.id,
  answer_base64: `data:image/png;base64,${btoa('drawing')}`,
});
const [answer] = await submitted;
const image = await fetch(base + answer.answer_image_url);
assert.equal(await image.text(), 'drawing');

const judged = waitFor(
  player,
  'judge:updated',
  (j) => j.judgment_result === 'correct',
);
const scored = waitFor(host, 'participants:updated', ([p]) => p.score === 10);
host.emit('judge:update', answer.id, {
  judgment_result: 'correct',
  awarded_points: 10,
});
await Promise.all([judged, scored]);

host.close();
player.close();
console.log('smoke ok');
