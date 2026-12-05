import { readFile, writeFile } from 'node:fs/promises';
import { oneBase, hasOneCredentials, getOneToken, fetchOneRate, fetchOneSchedule } from './one-api.js';
import { normalizeOne } from './normalize-one.js';

const request = JSON.parse(await readFile(new URL('../public/data/request.json', import.meta.url), 'utf8'));
const current = JSON.parse(await readFile(new URL('../public/data/rates.json', import.meta.url), 'utf8'));
const carriers = current.carriers.map(carrier => ({ ...carrier, offer: null }));
const one = carriers.find(carrier => carrier.id === 'one');
let dataMode = 'awaiting-connection';
let generatedAt = null;

if (!hasOneCredentials()) {
  one.connection = 'awaiting-credentials';
  one.status = 'Menunggu kredensial dan persetujuan API produksi';
} else {
  try {
    const base = oneBase();
    const token = await getOneToken(base);
    const [rateResponse, scheduleResponse] = await Promise.all([
      fetchOneRate(base, token, request),
      fetchOneSchedule(base, token, request).catch(() => null)
    ]);
    const offers = normalizeOne(rateResponse, scheduleResponse, request);
    if (!offers.length) {
      one.connection = 'connected-empty';
      one.status = 'API terhubung; tidak ada tarif kontrak yang cocok untuk permintaan ini';
    } else {
      one.connection = 'connected';
      one.status = `${offers.length} opsi tarif kontrak diterima; perlu pemeriksaan sebelum dikutip`;
      one.offers = offers;
      one.offer = offers[0];
      generatedAt = new Date().toISOString();
      dataMode = 'live-api';
    }
  } catch (error) {
    one.connection = 'connection-error';
    one.status = `Koneksi API belum berhasil (${error.message}) Periksa kredensial, persetujuan produk, dan konfigurasi endpoint.`;
  }
}

const output = {
  schemaVersion: 1,
  generatedAt,
  dataMode,
  request,
  carriers,
  notes: [
    'Harga hanya berasal dari respons API produksi yang berhasil; tidak ada harga contoh.',
    'Tanda — berarti data belum tersedia, bukan nol.',
    'Tarif kontrak ONE berbeda dari ONE QUOTE spot dan tidak menjamin space/equipment.',
    'Komponen biaya perlu diperiksa berdasarkan mata uang, basis, freight term, dan status inklusi.',
    'Hak akses akun portal tidak otomatis memberikan hak akses API produksi.'
  ]
};
await writeFile(new URL('../public/data/rates.json', import.meta.url), `${JSON.stringify(output, null, 2)}\n`);
console.log(`Preview JSON diperbarui: ${dataMode}; ONE=${one.connection}.`);
