/*
 * SMSBoosting MCP - core logic.
 *
 * Dependency-free on purpose: this module owns API call, response unwrapping,
 * explicit-send confirmation, idempotency and safe logging. The transport
 * layer (index.js) imports this; mock tests import this with a fake fetch.
 *
 * No prices, rate tables, cost fields or competitor comparisons anywhere.
 */

import crypto from 'node:crypto';

const BASE = process.env.SMSBOOSTING_API_BASE ||
  'https://login.smsboosting.com/sms-boot/sms/boosting/v1';
const DEFAULT_TIMEOUT_MS = 20000;
const DEDUPE_WINDOW_MS = 60 * 1000;

// hash -> { requestId, sentAt, result }. Only successful sends are cached.
const sendCache = new Map();

function pruneCache(now = Date.now()) {
  for (const [k, v] of sendCache) {
    if (now - v.sentAt > DEDUPE_WINDOW_MS) sendCache.delete(k);
  }
}

function requireKey(opts = {}) {
  const key = opts.apiKey || process.env.SMSBOOSTING_API_KEY;
  if (!key) {
    throw new Error(
      'SMSBOOSTING_API_KEY is not set. Each user must supply their own interface key via environment variable.'
    );
  }
  return key;
}

// Unwrap the Jeecg envelope. A failed envelope is surfaced as an error so the
// MCP client sees a tool error instead of a false success.
export function unwrapEnvelope(payload) {
  if (!payload || typeof payload !== 'object') return payload;
  if ('success' in payload && payload.success === false) {
    const code = payload.code !== undefined ? ` (code ${payload.code})` : '';
    throw new Error(`${payload.message || 'SMSBoosting API error'}${code}`);
  }
  return Object.prototype.hasOwnProperty.call(payload, 'result')
    ? payload.result
    : payload;
}

// Returns only a short fingerprint. Never log full key, number or message body.
export function fingerprint(value) {
  return crypto.createHash('sha256').update(String(value)).digest('hex').slice(0, 12);
}

async function callApi(path, body, opts = {}) {
  const key = requireKey(opts);
  const fetchFn = opts.fetchFn || globalThis.fetch;
  if (typeof fetchFn !== 'function') {
    throw new Error('No fetch implementation available.');
  }
  const timeoutMs = opts.timeoutMs || DEFAULT_TIMEOUT_MS;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let response;
  try {
    response = await fetchFn(`${BASE}${path}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/json',
        ...(opts.requestId ? { 'X-Request-Id': opts.requestId } : {}),
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
  } catch (err) {
    if (err && err.name === 'AbortError') {
      // Deliberately do NOT auto-retry: a timed-out send may already be
      // accepted upstream. Retrying could duplicate delivery and charging.
      throw new Error(`Request to ${path} timed out after ${timeoutMs}ms. Check send history before retrying.`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }

  const ok = response && typeof response.ok === 'boolean' ? response.ok : true;
  const status = response && response.status;
  if (!ok) {
    let detail = '';
    try { detail = await response.text(); } catch (_) { /* ignore */ }
    throw new Error(`SMSBoosting HTTP ${status || 'error'}${detail ? ': ' + detail.slice(0, 300) : ''}`);
  }
  let json;
  try {
    json = typeof response.json === 'function'
      ? await response.json()
      : JSON.parse(await response.text());
  } catch (_) {
    throw new Error('SMSBoosting returned a non-JSON response.');
  }
  return unwrapEnvelope(json);
}

export async function getBalance(opts = {}) {
  return callApi('/balance', {}, opts);
}

export async function getMessageStatus(ids, opts = {}) {
  if (typeof ids !== 'string' || !ids.trim()) {
    throw new Error('ids must be a comma-separated string of query IDs.');
  }
  return callApi('/status', { ids }, opts);
}

/*
 * sendSms - the ONLY mutating tool.
 *
 * `confirm` must be literally true. A model must not send just because it
 * inferred intent: the caller has to pass an explicit confirmation field.
 * Idempotency: identical (numbers + content) within the window returns the
 * cached successful result instead of sending again.
 */
export async function sendSms(args, opts = {}) {
  const { numbers, content, smstype, confirm } = args || {};
  if (confirm !== true) {
    throw new Error(
      'Send requires explicit confirmation. Set confirm=true only after the user clearly asked to send this exact message.'
    );
  }
  if (typeof numbers !== 'string' || !/^\d{6,15}$/.test(numbers)) {
    throw new Error('numbers must be E.164 digits WITHOUT leading + (6-15 digits).');
  }
  if (typeof content !== 'string' || !content.trim()) {
    throw new Error('content must be a non-empty string.');
  }

  const key = fingerprint(`${numbers}|${content}|${smstype || ''}`);
  pruneCache();
  const cached = sendCache.get(key);
  if (cached) {
    return {
      ...cached.result,
      idempotent_replay: true,
      request_id: cached.requestId,
    };
  }

  const requestId = opts.requestId || crypto.randomUUID();
  const payload = { numbers, content };
  if (smstype) payload.smstype = smstype;

  // Do not cache failures: a failed send may legitimately be retried.
  const result = await callApi('/messages/simple', payload, { ...opts, requestId });
  sendCache.set(key, { requestId, sentAt: Date.now(), result });
  return { ...result, request_id: requestId, idempotent_replay: false };
}

// Test helper: clear the in-process idempotency cache.
export function clearSendCache() {
  sendCache.clear();
}
