const test = require('node:test');
const assert = require('node:assert/strict');
const app = require('../src/app');
const translationService = require('../src/services/translationService');

let server;
let baseUrl;

test.before(async () => {
  await new Promise((resolve) => {
    server = app.listen(0, () => {
      const { port } = server.address();
      baseUrl = `http://127.0.0.1:${port}`;
      resolve();
    });
  });
});

test.after(async () => {
  await new Promise((resolve) => {
    server.close(resolve);
  });
});

test('GET /api/health returns ok with indexed asset counts', async () => {
  const res = await fetch(`${baseUrl}/api/health`);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.success, true);
  assert.equal(body.status, 'ok');
  assert.ok(body.assets.phrasesCount > 0, 'Expected indexed phrase GIFs');
  assert.equal(body.assets.lettersCount, 26, 'Expected 26 alphabet images');
  assert.equal(body.speech.workerAvailable, true);
});

test('GET /api/assets/phrases and /api/assets/letters return valid URLs without local paths', async () => {
  const [phrasesRes, lettersRes] = await Promise.all([
    fetch(`${baseUrl}/api/assets/phrases`),
    fetch(`${baseUrl}/api/assets/letters`),
  ]);

  assert.equal(phrasesRes.status, 200);
  assert.equal(lettersRes.status, 200);

  const phrasesBody = await phrasesRes.json();
  const lettersBody = await lettersRes.json();

  assert.equal(phrasesBody.success, true);
  assert.ok(phrasesBody.count > 0);
  for (const item of phrasesBody.data) {
    assert.ok(item.url.startsWith('/assets/phrases/'));
    assert.ok(!item.url.includes(':\\'));
  }

  assert.equal(lettersBody.success, true);
  assert.equal(lettersBody.count, 26);
  for (const item of lettersBody.data) {
    assert.ok(item.url.startsWith('/assets/letters/'));
  }
});

test('Case 1 & 2: "Good morning" and "Hello" match exact phrase GIFs only', async () => {
  for (const [input, expectedUrl] of [
    ['  Good Morning!  ', '/assets/phrases/good%20morning.gif'],
    ['Hello', '/assets/phrases/hello.gif'],
  ]) {
    const res = await fetch(`${baseUrl}/api/translation/text`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: input }),
    });

    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.success, true);
    assert.equal(body.data.matchType, 'phrase');
    assert.equal(body.data.phraseAsset.url, expectedUrl);
    assert.deepEqual(body.data.letterAssets, []);
    assert.equal(body.data.message, 'Sign translation ready');

    const gifRes = await fetch(`${baseUrl}${body.data.phraseAsset.url}`);
    assert.equal(gifRes.status, 200);
    assert.ok(gifRes.headers.get('content-type').includes('image/gif'));
  }
});

test('Case 3: "Enna" falls back to E, N, N, A alphabet sign images in order', async () => {
  const res = await fetch(`${baseUrl}/api/translation/text`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: 'Enna' }),
  });

  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.success, true);
  assert.equal(body.data.matchType, 'letters');
  assert.equal(body.data.phraseAsset, null);
  assert.deepEqual(
    body.data.letterAssets.map((item) => item.url),
    [
      '/assets/letters/e.jpg',
      '/assets/letters/n.jpg',
      '/assets/letters/n.jpg',
      '/assets/letters/a.jpg',
    ]
  );

  // Verify each letter image is served cleanly
  for (const item of body.data.letterAssets) {
    const imgRes = await fetch(`${baseUrl}${item.url}`);
    assert.equal(imgRes.status, 200);
  }
});

test('Case 4: Unmatched sentence falls back to corresponding alphabet images in sequence', async () => {
  const res = await fetch(`${baseUrl}/api/translation/text`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: 'How are you today?' }),
  });

  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.success, true);
  assert.equal(body.data.matchType, 'letters');
  assert.equal(body.data.phraseAsset, null);
  assert.deepEqual(
    body.data.letterAssets.map((item) => item.url),
    'howareyoutoday'.split('').map((ch) => `/assets/letters/${ch}.jpg`)
  );
});

test('Case 5: Empty speech produces no translation output and API rejects empty input', async () => {
  const internalEmpty = translationService.translateText('   ');
  assert.equal(internalEmpty.matchType, 'none');
  assert.equal(internalEmpty.phraseAsset, null);
  assert.deepEqual(internalEmpty.letterAssets, []);

  const emptyRes = await fetch(`${baseUrl}/api/translation/text`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: '   ' }),
  });
  assert.equal(emptyRes.status, 400);

  const missingRes = await fetch(`${baseUrl}/api/translation/text`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({}),
  });
  assert.equal(missingRes.status, 400);
});

test('Case 6: Non-alphabetic input and missing alphabet images are handled gracefully', async () => {
  const res = await fetch(`${baseUrl}/api/translation/text`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: '12345!' }),
  });

  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.success, true);
  assert.equal(body.data.matchType, 'none');
  assert.equal(body.data.phraseAsset, null);
  assert.deepEqual(body.data.letterAssets, []);
  assert.equal(body.data.message, 'Sign not available for this phrase yet.');

  const traversalRes = await fetch(`${baseUrl}/assets/phrases/..%2Fmain1.py`);
  assert.equal(traversalRes.status, 404);

  const missingLetterRes = await fetch(`${baseUrl}/assets/letters/nonexistent.jpg`);
  assert.equal(missingLetterRes.status, 404);
});

test('Speech start/stop endpoints manage session lifecycle without crashing', async () => {
  const statusBefore = await fetch(`${baseUrl}/api/speech/status`);
  assert.equal(statusBefore.status, 200);
  const statusBody = await statusBefore.json();
  assert.equal(statusBody.data.isListening, false);

  const startRes = await fetch(`${baseUrl}/api/speech/start`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ engine: 'auto' }),
  });
  assert.equal(startRes.status, 200);

  const dupRes = await fetch(`${baseUrl}/api/speech/start`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ engine: 'auto' }),
  });
  assert.equal(dupRes.status, 409);

  const stopRes = await fetch(`${baseUrl}/api/speech/stop`, {
    method: 'POST',
  });
  assert.equal(stopRes.status, 200);
  const stopBody = await stopRes.json();
  assert.equal(stopBody.success, true);
  assert.equal(stopBody.data.stopped, true);
});
