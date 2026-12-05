import test from 'node:test';
import assert from 'node:assert/strict';
import { oneBase, hasOneCredentials, getOneToken, fetchOneRate, fetchOneSchedule } from '../scripts/one-api.js';
import { normalizeOne } from '../scripts/normalize-one.js';

const env = { ONE_CLIENT_ID: 'client', ONE_CLIENT_SECRET: 'secret', ONE_API_KEY: 'key', ONE_USER_GROUP: 'G-test' };
const request = { origin: 'IDJKT', destination: 'DEHAM', receiptTerm: 'CY', deliveryTerm: 'CY', etd: '2026-12-05', cargoType: 'DR', equipment: '40HC', commodity: 'Mesin baru', commodityCode: '8479' };

test('kredensial lengkap dan host ONE divalidasi', () => {
  assert.equal(hasOneCredentials(env), true);
  assert.equal(hasOneCredentials({}), false);
  assert.equal(oneBase({}), 'https://one-prod.one-line.com');
  assert.throws(() => oneBase({ ONE_API_BASE_URL: 'https://example.com' }));
  assert.throws(() => oneBase({ ONE_API_BASE_URL: 'http://one-prod.one-line.com' }));
});

test('token memakai Basic client credentials dan API key tanpa password portal', async () => {
  const original = globalThis.fetch;
  let captured;
  globalThis.fetch = async (url, options) => {
    captured = { url, options };
    return new Response(JSON.stringify({ access_token: 'token' }), { status: 200 });
  };
  try {
    assert.equal(await getOneToken('https://one-prod.one-line.com', env), 'token');
    assert.equal(captured.options.headers.apikey, 'key');
    assert.match(captured.options.headers.Authorization, /^Basic /);
    assert.equal(captured.url, 'https://one-prod.one-line.com/oauth/accesstoken?grant_type=client_credentials');
  } finally { globalThis.fetch = original; }
});

test('request rate dan schedule memakai parameter rute serta equipment', async () => {
  const original = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, options) => {
    calls.push({ url, options });
    return new Response(url.includes('rateDetails') ? '{"contents":[]}' : '[]', { status: 200 });
  };
  try {
    await fetchOneRate('https://one-prod.one-line.com', 'token', request, env);
    await fetchOneSchedule('https://one-prod.one-line.com', 'token', request, env);
    const body = JSON.parse(calls[0].options.body);
    assert.equal(body.porCode, 'IDJKT');
    assert.equal(body.delCode, 'DEHAM');
    assert.deepEqual(body.containerSize, ['40HC']);
    assert.equal(calls[0].options.headers.apikey, 'key');
    assert.ok(calls[0].options.headers.jwt.split('.').length === 3);
    assert.match(calls[1].url, /placeOfReceipt=IDJKT/);
    assert.match(calls[1].url, /departureStartDate=2026-12-05/);
  } finally { globalThis.fetch = original; }
});

test('normalisasi mempertahankan mata uang, basis, inklusi, free time, dan schedule', () => {
  const rate = { contents: [[{
    contract: { contractNumber: 'Q-CONTRACT', amendment: 2 },
    route: { placeOfReceipt: 'IDJKT', delivery: 'DEHAM', transitTime: 44, destinationVia: ['SGSIN'] },
    groupCommodity: { groupCommodityName: 'FAK' },
    rate: [{
      oceanFreight: 1000, oftCurrency: 'USD', ratingUnit: '40HC', freightTerm: 'P', rateExpirationDate: '2026-12-31',
      surcharge: [
        { chargeCode: 'THL', chargeAmount: 145, currency: 'USD', ratingUnit: '40HC', inclusive: 'N', freightTerm: 'P' },
        { chargeCode: 'DOC', chargeAmount: 100000, currency: 'IDR', ratingUnit: 'BL', inclusive: 'N', freightTerm: 'P' },
        { chargeCode: 'CAF', chargeAmount: 0, currency: 'USD', ratingUnit: 'PC', inclusive: 'Y', freightTerm: 'P' }
      ],
      originArbitrary: [{ chargeCode: 'OAR', chargeAmount: 20, currency: 'USD', ratingUnit: '40HC', freightTerm: 'P' }]
    }],
    demurrageDetention: [{ tariffType: 'I/B Demurrage', freeTime: 5, freeTimeExclusion: 'Calendar Day', source: 'Contract' }]
  }]] };
  const schedule = [{ transitTime: 44, legs: [
    { departure: { dateTime: '2026-12-05T08:00:00+07:00' }, arrival: { location: { UNLocationCode: 'SGSIN' } }, transport: { vessel: { name: 'VESSEL A' }, universalExportVoyageReference: '2601W' } },
    { arrival: { dateTime: '2027-01-18T08:00:00+01:00' }, transport: { vessel: { name: 'VESSEL B' } } }
  ], cutOffTimes: [{ cutOffDateTimeCode: 'VCO', cutOffDateTime: '2026-12-03T12:00:00+07:00' }] }];
  const [offer] = normalizeOne(rate, schedule, request);
  assert.equal(offer.reference, 'Q-CONTRACT / amendment 2');
  assert.equal(offer.charges.length, 5);
  assert.equal(offer.charges[2].currency, 'IDR');
  assert.equal(offer.charges[2].basis, 'BL');
  assert.equal(offer.charges[3].included, true);
  assert.equal(offer.charges[4].category, 'origin');
  assert.equal(offer.schedule.etd, '2026-12-05T08:00:00+07:00');
  assert.equal(offer.schedule.vessels[0].name, 'VESSEL A');
  assert.equal(offer.freeTime[0].days, 5);
  assert.equal(offer.verification, 'needs-review');
});

test('respons kosong tidak menghasilkan harga', () => {
  assert.deepEqual(normalizeOne({ contents: [] }, [], request), []);
  assert.deepEqual(normalizeOne(null, null, request), []);
});
