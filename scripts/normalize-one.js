const money = (amount, currency, basis, included = false) => ({ amount, currency, basis, included });

function normalizeSchedule(routes) {
  if (!Array.isArray(routes) || !routes.length) return null;
  const route = routes[0];
  const legs = Array.isArray(route.legs) ? route.legs : [];
  const first = legs[0];
  const last = legs.at(-1);
  const vessels = legs.map(leg => ({
    name: leg.transport?.vessel?.name || null,
    imo: leg.transport?.vessel?.vesselIMONumber || null,
    voyage: leg.transport?.universalExportVoyageReference || null,
    service: leg.transport?.carrierServiceName || leg.transport?.carrierServiceCode || null
  }));
  return {
    etd: first?.departure?.dateTime || null,
    eta: last?.arrival?.dateTime || null,
    transitDays: Number.isFinite(route.transitTime) ? route.transitTime : null,
    via: legs.slice(0, -1).map(leg => leg.arrival?.location?.locationName || leg.arrival?.location?.UNLocationCode).filter(Boolean),
    vessels,
    cutoffs: (route.cutOffTimes || []).map(item => ({ code: item.cutOffDateTimeCode, at: item.cutOffDateTime })),
    source: 'ONE Point-to-Point Schedule API'
  };
}

function normalizeFreeTime(records) {
  return (records || []).map(item => ({
    direction: String(item.tariffType || '').startsWith('O/B') ? 'origin' : 'destination',
    type: item.tariffType || null,
    days: Number.isFinite(item.freeTime) ? item.freeTime : null,
    dayType: item.freeTimeExclusion || null,
    source: item.source || null,
    effectiveDate: item.effectiveDate || null,
    expirationDate: item.expirationDate || null,
    remark: item.demurrageDetentionRemark || null,
    afterFreeTime: null
  }));
}

export function normalizeOne(rateResponse, scheduleResponse, request) {
  const records = (rateResponse?.contents || []).flat().filter(Boolean);
  const offers = [];
  for (const record of records) {
    const route = record.route || {};
    if (route.placeOfReceipt && route.placeOfReceipt !== request.origin) continue;
    if (route.delivery && route.delivery !== request.destination) continue;
    for (const rate of record.rate || []) {
      if (!Number.isFinite(rate.oceanFreight) || !rate.oftCurrency || !rate.ratingUnit) continue;
      const charges = [money(rate.oceanFreight, rate.oftCurrency, rate.ratingUnit, false)];
      for (const item of rate.surcharge || []) {
        if (!Number.isFinite(item.chargeAmount) || !item.currency || !item.ratingUnit) continue;
        charges.push({
          ...money(item.chargeAmount, item.currency, item.ratingUnit, item.inclusive === 'Y'),
          code: item.chargeCode || null,
          category: 'unclassified',
          inclusion: item.inclusive || null,
          freightTerm: item.freightTerm || null,
          usdEquivalent: Number.isFinite(item.usdChargeAmount) ? item.usdChargeAmount : null,
          exchangeRatio: Number.isFinite(item.exchangeRatio) ? item.exchangeRatio : null,
          effectiveDate: item.surchargeEffectiveDate || null,
          expirationDate: item.surchargeExpirationDate || null,
          note: item.surchargeNote || null
        });
      }
      for (const [category, items] of [['origin', rate.originArbitrary], ['destination', rate.destinationArbitrary]]) {
        for (const item of items || []) {
          if (!Number.isFinite(item.chargeAmount) || !item.currency || !item.ratingUnit) continue;
          charges.push({
            ...money(item.chargeAmount, item.currency, item.ratingUnit),
            code: item.chargeCode || null,
            category,
            inclusion: null,
            freightTerm: item.freightTerm || null,
            effectiveDate: item.originArbitraryEffectiveDate || null,
            expirationDate: item.originArbitraryExpirationDate || null,
            note: item.arbitraryNote || null
          });
        }
      }
      offers.push({
        product: 'ONE Contract Rate',
        reference: record.contract?.contractNumber ? `${record.contract.contractNumber} / amendment ${record.contract.amendment ?? '—'}` : null,
        contractEffectiveDate: record.contract?.contractEffectiveDate || null,
        contractExpirationDate: record.contract?.contractExpirationDate || null,
        effectiveDate: rate.rateEffectiveDate || null,
        validUntil: rate.rateExpirationDate || null,
        freightTerm: rate.freightTerm || null,
        commodity: record.groupCommodity || null,
        route: {
          transitDays: Number.isFinite(route.transitTime) ? route.transitTime : null,
          originVia: route.originVia || [],
          destinationVia: route.destinationVia || [],
          note: route.routeNote || null
        },
        schedule: normalizeSchedule(scheduleResponse),
        charges,
        freeTime: normalizeFreeTime(record.demurrageDetention),
        notes: [rate.rateNote, 'Harga kontrak; bukan ONE QUOTE spot. Space dan equipment belum dikonfirmasi.'].filter(Boolean),
        verification: 'needs-review'
      });
    }
  }
  return offers;
}
