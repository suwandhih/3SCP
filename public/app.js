const state = { data: null, carrierId: 'one', view: 'comparison' };
const $ = selector => document.querySelector(selector);
const text = value => value === null || value === undefined || value === '' ? '—' : String(value);
const number = value => Number.isFinite(value) ? new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 }).format(value) : '—';
const money = (value, currency) => Number.isFinite(value) ? `${currency} ${number(value)}` : '—';
const date = value => {
  if (!value) return '—';
  const parsed = new Date(value.length === 10 ? `${value}T00:00:00` : value);
  return Number.isNaN(parsed.getTime()) ? value : new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: value.includes('T') ? 'short' : undefined }).format(parsed);
};
const connectionLabel = status => ({
  connected: 'API terhubung', 'connected-empty': 'Terhubung · nol penawaran',
  'awaiting-credentials': 'Menunggu akses API', 'connection-error': 'Koneksi perlu diperiksa',
  'not-connected': 'Belum terhubung'
}[status] || 'Belum terhubung');
const connectionClass = status => status === 'connected' ? 'success' : status === 'connection-error' ? 'warning' : 'neutral';

function chargesOf(offer) { return offer?.charges || []; }
function sums(offer, predicate) {
  const groups = {};
  for (const charge of chargesOf(offer).filter(predicate)) {
    if (charge.included || !Number.isFinite(charge.amount)) continue;
    groups[charge.currency] = (groups[charge.currency] || 0) + charge.amount;
  }
  return Object.entries(groups).map(([currency, amount]) => money(amount, currency)).join(' + ') || '—';
}
function freight(offer) {
  if (!offer) return '—';
  const first = chargesOf(offer)[0];
  return first ? money(first.amount, first.currency) : '—';
}
function originCharges(offer, currency) {
  return sums(offer, charge => charge.currency === currency && charge.category === 'origin');
}
function scheduleOf(offer) { return offer?.schedule || {}; }
function validityClass(offer) {
  return offer?.validUntil && offer.validUntil < state.data.request.validUntil ? 'warning-text' : '';
}

function renderSummary() {
  const { carriers, generatedAt, dataMode } = state.data;
  const connected = carriers.filter(carrier => carrier.connection === 'connected').length;
  $('#connectionSummary').textContent = `${connected} dari ${carriers.length} carrier terhubung`;
  $('#generatedAt').textContent = generatedAt ? `Data API diambil ${date(generatedAt)}` : 'Belum ada pengambilan harga live';
  $('#dataMode').textContent = dataMode === 'live-api' ? 'DATA API' : 'PREVIEW STATUS';
  $('#dataMode').className = `mode ${dataMode === 'live-api' ? 'success' : 'neutral'}`;
}

function renderCarriers() {
  $('#carrierGrid').replaceChildren();
  for (const carrier of state.data.carriers) {
    const button = document.createElement('button');
    button.className = `carrier-card${state.carrierId === carrier.id ? ' selected' : ''}`;
    button.dataset.carrier = carrier.id;
    button.setAttribute('aria-pressed', String(state.carrierId === carrier.id));
    const title = document.createElement('span');
    title.className = 'carrier-name'; title.textContent = carrier.name;
    const product = document.createElement('span');
    product.className = 'carrier-product'; product.textContent = carrier.product;
    const status = document.createElement('span');
    status.className = `status ${connectionClass(carrier.connection)}`; status.textContent = connectionLabel(carrier.connection);
    const price = document.createElement('strong');
    price.className = 'carrier-price'; price.textContent = freight(carrier.offer);
    button.append(title, product, status, price);
    button.addEventListener('click', () => { state.carrierId = carrier.id; renderAll(); });
    $('#carrierGrid').append(button);
  }
}

function renderComparison() {
  $('#comparisonBody').replaceChildren();
  for (const carrier of state.data.carriers) {
    const offer = carrier.offer;
    const schedule = scheduleOf(offer);
    const values = [
      carrier.name, carrier.product, date(schedule.etd), number(schedule.transitDays ?? offer?.route?.transitDays),
      (schedule.via || offer?.route?.destinationVia || []).join(', ') || '—', freight(offer),
      originCharges(offer, 'USD'), originCharges(offer, 'IDR'), date(offer?.validUntil),
      connectionLabel(carrier.connection)
    ];
    const row = document.createElement('tr');
    if (carrier.id === state.carrierId) row.className = 'active-row';
    values.forEach((value, index) => {
      const cell = document.createElement('td');
      cell.textContent = text(value);
      cell.dataset.label = ['Carrier', 'Produk', 'ETD', 'Transit (hari)', 'Via', 'Basic freight', 'Origin USD', 'Origin IDR', 'Validitas', 'Status'][index];
      if (index === 8) cell.className = validityClass(offer);
      row.append(cell);
    });
    row.addEventListener('click', () => { state.carrierId = carrier.id; renderAll(); });
    $('#comparisonBody').append(row);
  }
}

function renderDetail() {
  const carrier = state.data.carriers.find(item => item.id === state.carrierId);
  const offer = carrier.offer;
  $('#detailTitle').textContent = carrier.name;
  $('#detailProduct').textContent = carrier.product;
  $('#detailStatus').textContent = carrier.status;
  $('#detailStatus').className = `status ${connectionClass(carrier.connection)}`;
  $('#detailReference').textContent = text(offer?.reference);
  $('#detailValidity').textContent = date(offer?.validUntil);
  $('#detailValidity').className = validityClass(offer);
  $('#detailVerification').textContent = offer ? 'Perlu pemeriksaan internal sebelum dikutip' : 'Belum ada penawaran untuk diperiksa';
  const schedule = scheduleOf(offer);
  $('#detailSchedule').textContent = offer ? `${date(schedule.etd)} · ${number(schedule.transitDays ?? offer.route?.transitDays)} hari · ${(schedule.via || offer.route?.destinationVia || []).join(', ') || 'via belum tersedia'}` : '—';
  $('#detailVessels').textContent = schedule.vessels?.map(vessel => [vessel.name, vessel.voyage].filter(Boolean).join(' / ')).join(' → ') || '—';
  $('#detailCutoffs').textContent = schedule.cutoffs?.map(item => `${item.code}: ${date(item.at)}`).join(' · ') || '—';
  $('#detailCommodity').textContent = offer?.commodity?.groupCommodityName || state.data.request.commodity;
  $('#detailNote').textContent = offer?.notes?.join(' ') || carrier.status;
}

function renderCharges() {
  const carrier = state.data.carriers.find(item => item.id === state.carrierId);
  $('#chargesTitle').textContent = `Rincian biaya · ${carrier.name}`;
  $('#chargesBody').replaceChildren();
  const charges = chargesOf(carrier.offer);
  $('#chargesEmpty').hidden = charges.length > 0;
  $('#chargesTable').hidden = charges.length === 0;
  for (const charge of charges) {
    const values = [charge.category || 'freight', charge.code || 'Ocean Freight', charge.basis, charge.currency, number(charge.amount), charge.included ? 'Termasuk' : charge.inclusion === 'N' ? 'Belum termasuk' : 'Perlu verifikasi', charge.freightTerm || '—'];
    const row = document.createElement('tr');
    values.forEach((value, index) => {
      const cell = document.createElement('td'); cell.textContent = text(value);
      cell.dataset.label = ['Kategori', 'Komponen', 'Basis', 'Mata uang', 'Jumlah', 'Inklusi', 'Term'][index];
      row.append(cell);
    });
    $('#chargesBody').append(row);
  }
}

function renderFreeTime() {
  const carrier = state.data.carriers.find(item => item.id === state.carrierId);
  $('#freeTimeTitle').textContent = `Free time · ${carrier.name}`;
  $('#freeTimeBody').replaceChildren();
  const rows = carrier.offer?.freeTime || [];
  $('#freeTimeEmpty').hidden = rows.length > 0;
  $('#freeTimeTable').hidden = rows.length === 0;
  for (const item of rows) {
    const values = [item.direction === 'origin' ? 'Origin' : 'Destination', item.type, item.days, item.dayType, item.source, item.afterFreeTime, `${date(item.effectiveDate)} — ${date(item.expirationDate)}`];
    const row = document.createElement('tr');
    values.forEach((value, index) => {
      const cell = document.createElement('td'); cell.textContent = text(value);
      cell.dataset.label = ['Lokasi', 'Jenis', 'Hari', 'Basis hari', 'Sumber', 'Setelah free time', 'Masa berlaku'][index];
      row.append(cell);
    });
    $('#freeTimeBody').append(row);
  }
}

function renderNotes() {
  const carrier = state.data.carriers.find(item => item.id === state.carrierId);
  $('#notesTitle').textContent = `Catatan · ${carrier.name}`;
  $('#carrierNotes').replaceChildren();
  const notes = [...state.data.notes, carrier.status, ...(carrier.offer?.notes || [])];
  for (const note of notes) {
    const item = document.createElement('li'); item.textContent = note; $('#carrierNotes').append(item);
  }
}

function renderAll() {
  renderCarriers(); renderComparison(); renderDetail(); renderCharges(); renderFreeTime(); renderNotes();
  document.querySelectorAll('[data-view]').forEach(button => {
    const active = button.dataset.view === state.view;
    button.classList.toggle('active', active); button.setAttribute('aria-selected', String(active));
    $(`#${button.dataset.view}Panel`).hidden = !active;
  });
}

function downloadReport() {
  const clone = document.documentElement.cloneNode(true);
  clone.querySelectorAll('script, #downloadReport, #refreshData').forEach(element => element.remove());
  clone.querySelectorAll('[hidden]').forEach(element => element.remove());
  const report = `<!doctype html>\n${clone.outerHTML}`;
  const url = URL.createObjectURL(new Blob([report], { type: 'text/html;charset=utf-8' }));
  const link = document.createElement('a'); link.href = url; link.download = `3SCP-rate-${new Date().toISOString().slice(0, 10)}.html`;
  document.body.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 30000);
}

async function load() {
  try {
    const response = await fetch(`data/rates.json?v=${Date.now()}`, { cache: 'no-store' });
    if (!response.ok) throw new Error('JSON tidak dapat dibaca');
    state.data = await response.json();
    if (!Array.isArray(state.data.carriers) || state.data.carriers.length !== 7) throw new Error('Struktur JSON tidak sesuai');
    $('#requestTitle').textContent = `${state.data.request.originName} (${state.data.request.origin}) → ${state.data.request.destinationName} (${state.data.request.destination})`;
    $('#requestMeta').textContent = `${state.data.request.units} × ${state.data.request.equipment} ${state.data.request.cargoType} · ${state.data.request.receiptTerm}/${state.data.request.deliveryTerm} · ${number(state.data.request.weightKg)} kg · ${state.data.request.commodity}`;
    $('#requestDates').textContent = `ETD ${date(state.data.request.etd)} · target validitas ${date(state.data.request.validUntil)}`;
    renderSummary(); renderAll();
  } catch (error) {
    $('#fatalError').hidden = false; $('#fatalError').textContent = `Data preview belum dapat dimuat: ${error.message}`;
  }
}

document.querySelectorAll('[data-view]').forEach(button => button.addEventListener('click', () => { state.view = button.dataset.view; renderAll(); }));
$('#downloadReport').addEventListener('click', downloadReport);
$('#refreshData').addEventListener('click', load);
load();
