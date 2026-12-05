import { createHmac, randomUUID } from 'node:crypto';

const DEFAULT_BASE = 'https://one-prod.one-line.com';
const ALLOWED_HOSTS = new Set(['one-prod.one-line.com', 'mockup.one-line.com']);

export function oneBase(env = process.env) {
  const url = new URL(env.ONE_API_BASE_URL || DEFAULT_BASE);
  if (url.protocol !== 'https:' || !ALLOWED_HOSTS.has(url.hostname) || url.username || url.password) {
    throw new Error('ONE_API_BASE_URL harus menggunakan host HTTPS ONE yang diizinkan.');
  }
  return url.origin;
}

export function hasOneCredentials(env = process.env) {
  return Boolean(env.ONE_CLIENT_ID && env.ONE_CLIENT_SECRET && env.ONE_API_KEY);
}

function jwt(secret, group, now = Date.now()) {
  const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
  const header = encode({ alg: 'HS256', typ: 'JWT' });
  const issued = Math.floor(now / 1000);
  const payload = encode({ 'user.group': group, iat: issued, exp: issued + 3600, nonce: randomUUID() });
  const signature = createHmac('sha256', secret).update(`${header}.${payload}`).digest('base64url');
  return `${header}.${payload}.${signature}`;
}

async function requestJson(url, options = {}) {
  const response = await fetch(url, { ...options, signal: AbortSignal.timeout(30000) });
  const text = await response.text();
  let body;
  try { body = text ? JSON.parse(text) : null; } catch { body = null; }
  if (!response.ok) {
    const error = new Error(`ONE API merespons HTTP ${response.status}.`);
    error.status = response.status;
    throw error;
  }
  if (body === null) throw new Error('Respons ONE bukan JSON yang valid.');
  return body;
}

export async function getOneToken(base, env = process.env) {
  const url = `${base}/oauth/accesstoken?grant_type=client_credentials`;
  const basic = Buffer.from(`${env.ONE_CLIENT_ID}:${env.ONE_CLIENT_SECRET}`).toString('base64');
  const body = await requestJson(url, {
    method: 'POST',
    headers: { Authorization: `Basic ${basic}`, apikey: env.ONE_API_KEY, Accept: 'application/json' }
  });
  if (!body.access_token) throw new Error('Token ONE tidak terdapat dalam respons.');
  return body.access_token;
}

export async function fetchOneRate(base, token, request, env = process.env) {
  const body = {
    porCode: request.origin,
    receiveTerm: request.receiptTerm,
    polCode: request.origin,
    podCode: request.destination,
    delCode: request.destination,
    deliveryTerm: request.deliveryTerm,
    effectiveDate: request.etd,
    contractNumber: env.ONE_CONTRACT_NUMBER || '',
    cargoType: request.cargoType,
    containerSize: [request.equipment],
    commodity: request.commodity,
    commodityCode: request.commodityCode,
    namedAccountCustomer: env.ONE_NAMED_ACCOUNT || '',
    amendment: env.ONE_AMENDMENT || ''
  };
  return requestJson(`${base}/pricing/simulation/rateDetails`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      apikey: env.ONE_API_KEY,
      jwt: jwt(env.ONE_CLIENT_SECRET, env.ONE_USER_GROUP || ''),
      'Content-Type': 'application/json',
      Accept: 'application/json'
    },
    body: JSON.stringify(body)
  });
}

export async function fetchOneSchedule(base, token, request, env = process.env) {
  const query = new URLSearchParams({
    placeOfReceipt: request.origin,
    placeOfDelivery: request.destination,
    departureStartDate: request.etd,
    departureEndDate: request.etd,
    receiptTypeAtOrigin: request.receiptTerm,
    deliveryTypeAtDestination: request.deliveryTerm
  });
  return requestJson(`${base}/v1/point-to-point-routes?${query}`, {
    headers: { Authorization: `Bearer ${token}`, apikey: env.ONE_API_KEY, Accept: 'application/json', 'API-Version': '1' }
  });
}
