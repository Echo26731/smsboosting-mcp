/*
 * Local mock validation. No network, no real key.
 * Covers: success, API failure, timeout, bad parameters, duplicate-send guard.
 * This validates LOGIC ONLY - it is not evidence that the real API is reachable
 * from this machine (egress is region-blocked here).
 */
import assert from 'node:assert/strict';
import { getBalance, getMessageStatus, sendSms, clearSendCache, unwrapEnvelope, fingerprint } from './core.js';

const KEY = 'TEST_KEY';
const calls = [];

const jsonResponse = (obj, ok = true, status = 200) => ({
  ok,
  status,
  json: async () => obj,
  text: async () => JSON.stringify(obj),
});

function makeFetch(handler) {
  return async (url, init) => {
    calls.push({ url, init });
    return handler(url, init);
  };
}

const okEnvelope = (result) => ({ success: true, code: 200, message: '', result });

async function t(label, fn) {
  await fn();
  console.log(`PASS  ${label}`);
}

async function main() {
  await t('envelope unwrap: success returns result', () => {
    assert.deepEqual(unwrapEnvelope(okEnvelope({ balance: 5 })), { balance: 5 });
  });

  await t('envelope unwrap: failure throws with message', () => {
    assert.throws(() => unwrapEnvelope({ success: false, code: 40302, message: 'trial restricted' }),
      /trial restricted.*40302/);
  });

  await t('fingerprint never contains raw input', () => {
    const fp = fingerprint('12025550123|secret message');
    assert.equal(fp.length, 12);
    assert.ok(!fp.includes('1202555'));
  });

  clearSendCache();
  await t('get_balance sends Bearer header and empty body', async () => {
    const fetchFn = makeFetch(() => Promise.resolve(jsonResponse(okEnvelope({ balance: 12 }))));
    const out = await getBalance({ apiKey: KEY, fetchFn });
    assert.deepEqual(out, { balance: 12 });
    assert.ok(calls.at(-1).url.endsWith('/balance'));
    assert.equal(calls.at(-1).init.headers.Authorization, 'Bearer TEST_KEY');
    assert.equal(calls.at(-1).init.body, '{}');
  });

  await t('get_message_status passes ids and validates input', async () => {
    const fetchFn = makeFetch(() => Promise.resolve(jsonResponse(okEnvelope({ array: [] }))));
    const out = await getMessageStatus('123,456', { apiKey: KEY, fetchFn });
    assert.deepEqual(out, { array: [] });
    assert.ok(calls.at(-1).url.endsWith('/status'));
    assert.equal(JSON.parse(calls.at(-1).init.body).ids, '123,456');
    await assert.rejects(() => getMessageStatus('', { apiKey: KEY, fetchFn }), /comma-separated/);
  });

  await t('send_sms refuses without explicit confirm', async () => {
    const before = calls.length;
    const fetchFn = makeFetch(() => Promise.resolve(jsonResponse(okEnvelope({ success: 1 }))));
    await assert.rejects(() => sendSms({ numbers: '12025550123', content: 'hi' }, { apiKey: KEY, fetchFn }),
      /explicit confirmation/);
    assert.equal(calls.length, before, 'no send should have been attempted');
  });

  await t('send_sms validates number format', async () => {
    const fetchFn = makeFetch(() => Promise.resolve(jsonResponse(okEnvelope({ success: 1 }))));
    await assert.rejects(() => sendSms({ numbers: '+12025550123', content: 'hi', confirm: true }, { apiKey: KEY, fetchFn }),
      /E.164 digits WITHOUT leading/);
  });

  await t('send_sms success returns request id', async () => {
    const fetchFn = makeFetch(() => Promise.resolve(jsonResponse(okEnvelope({ success: 1, fail: 0 }))));
    const out = await sendSms({ numbers: '12025550123', content: 'hi', confirm: true }, { apiKey: KEY, fetchFn });
    assert.equal(out.success, 1);
    assert.ok(out.request_id);
    assert.equal(out.idempotent_replay, false);
    assert.equal(JSON.parse(calls.at(-1).init.body).numbers, '12025550123');
  });

  await t('duplicate send within window returns replay, no second request', async () => {
    const before = calls.length;
    const fetchFn = makeFetch(() => Promise.resolve(jsonResponse(okEnvelope({ success: 1 }))));
    const out = await sendSms({ numbers: '12025550123', content: 'hi', confirm: true }, { apiKey: KEY, fetchFn });
    assert.equal(out.idempotent_replay, true);
    assert.equal(calls.length, before, 'must not hit API again');
  });

  await t('API failure surfaces as error, not cached', async () => {
    clearSendCache();
    const fetchFn = makeFetch(() => Promise.resolve(jsonResponse({ success: false, code: 40302, message: 'trial restricted' })));
    await assert.rejects(() => sendSms({ numbers: '12025550123', content: 'hi', confirm: true }, { apiKey: KEY, fetchFn }),
      /trial restricted/);
    // a later success must go through (failure not cached)
    const fetchFn2 = makeFetch(() => Promise.resolve(jsonResponse(okEnvelope({ success: 1 }))));
    const out = await sendSms({ numbers: '12025550123', content: 'hi', confirm: true }, { apiKey: KEY, fetchFn: fetchFn2 });
    assert.equal(out.idempotent_replay, false);
  });

  await t('timeout produces explicit no-retry message', async () => {
    const timeoutFetch = () => new Promise((_, reject) => {
      const e = new Error('aborted');
      e.name = 'AbortError';
      reject(e);
    });
    await assert.rejects(() => getBalance({ apiKey: KEY, fetchFn: timeoutFetch, timeoutMs: 20 }),
      /timed out.*Check send history before retrying/);
  });

  await t('missing key is blocked', async () => {
    delete process.env.SMSBOOSTING_API_KEY;
    await assert.rejects(() => getBalance({ fetchFn: makeFetch(() => Promise.resolve(jsonResponse(okEnvelope({})))) }),
      /SMSBOOSTING_API_KEY is not set/);
  });

  await t('non-ok HTTP surfaces status', async () => {
    const fetchFn = makeFetch(() => Promise.resolve(jsonResponse({}, false, 503)));
    await assert.rejects(() => getBalance({ apiKey: KEY, fetchFn }), /HTTP 503/);
  });

  console.log('\nALL MOCK TESTS PASSED - logic only, real API not contacted.');
}

main().catch((e) => { console.error('FAIL:', e.stack || e.message); process.exit(1); });
