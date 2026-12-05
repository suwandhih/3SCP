import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const json = async path => JSON.parse(await readFile(new URL(path, import.meta.url), 'utf8'));

test('JSON berisi tujuh carrier tanpa harga sebelum koneksi produksi', async () => {
  const data = await json('../public/data/rates.json');
  assert.equal(data.schemaVersion, 1);
  assert.equal(data.carriers.length, 7);
  assert.deepEqual(data.carriers.map(carrier => carrier.name), ['Maersk', 'ONE', 'CMA CGM', 'Evergreen', 'Hapag-Lloyd', 'MSC', 'OOCL']);
  assert.equal(data.dataMode, 'awaiting-connection');
  assert.equal(data.generatedAt, null);
  for (const carrier of data.carriers) {
    assert.equal(carrier.offer, null);
    assert.ok(carrier.status);
  }
});

test('permintaan tidak memakai tanggal atau harga workbook Oktober', async () => {
  const request = await json('../public/data/request.json');
  assert.equal(request.origin, 'IDJKT');
  assert.equal(request.destination, 'DEHAM');
  assert.equal(request.equipment, '40HC');
  assert.equal(request.units, 1);
  assert.equal(request.weightKg, 15000);
  assert.ok(!request.etd.startsWith('2026-10'));
  assert.ok(!request.validUntil.startsWith('2026-10'));
  assert.equal('freight' in request, false);
});

test('HTML menyediakan empat tampilan dan kontrol responsif', async () => {
  const html = await readFile(new URL('../public/index.html', import.meta.url), 'utf8');
  for (const id of ['comparisonPanel', 'chargesPanel', 'freeTimePanel', 'notesPanel', 'carrierGrid', 'downloadReport']) {
    assert.match(html, new RegExp(`id="${id}"`));
  }
  assert.match(html, /name="viewport"/);
  assert.doesNotMatch(html, /Arsip pilot|USD 4\.826|USD 4\.160/);
});

test('server lokal hanya mengizinkan aset publik', async () => {
  const source = await readFile(new URL('../server.js', import.meta.url), 'utf8');
  assert.match(source, /publicFiles/);
  assert.doesNotMatch(source, /portal|MAERSK_PASSWORD|3 SPC/);
});
