import { kopecksToRublesNumber, toKopecks, rublesIntFromKopecks } from './money.js';
import { addMinutesToTime, timeToMinutes } from './venueAvailability.js';

export const PRICE_CHANGED_CODE = 'PRICE_CHANGED';

const SLOT_MINUTES_BY_KIND = {
  pool: 45,
  sport: 60,
  loft: 60,
  meeting: 60,
  poker: 60,
};

export function categorySlotMinutes(venueKind) {
  return SLOT_MINUTES_BY_KIND[venueKind] || 60;
}

export function expandSelectedSlots({ time, durationMinutes, slots, slotMinutes }) {
  if (Array.isArray(slots) && slots.length > 0) {
    const starts = slots.map((item) => String(item).slice(0, 5));
    for (const start of starts) {
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(start)) {
        const err = new Error('Некорректный слот');
        err.status = 400;
        throw err;
      }
    }
    const unique = [...new Set(starts)].sort((a, b) => timeToMinutes(a) - timeToMinutes(b));
    for (let i = 1; i < unique.length; i += 1) {
      if (timeToMinutes(unique[i]) !== timeToMinutes(unique[i - 1]) + slotMinutes) {
        const err = new Error('Слоты должны идти подряд');
        err.status = 400;
        throw err;
      }
    }
    return unique.map((start) => ({ time: start, durationMinutes: slotMinutes }));
  }

  const total = Number(durationMinutes);
  const start = String(time).slice(0, 5);
  if (!Number.isInteger(total) || total < 15) {
    const err = new Error('Некорректная длительность');
    err.status = 400;
    throw err;
  }
  const quantum = total < slotMinutes ? total : slotMinutes;
  if (total % quantum !== 0) {
    const err = new Error('Длительность должна состоять из целых слотов');
    err.status = 400;
    throw err;
  }
  const expanded = [];
  for (let offset = 0; offset < total; offset += quantum) {
    expanded.push({
      time: addMinutesToTime(start, offset),
      durationMinutes: quantum,
    });
  }
  return expanded;
}

function windowRateKopecks(windows, basePrice, minuteOfDay) {
  for (const win of windows) {
    let from = timeToMinutes(win.from);
    let to = timeToMinutes(win.to);
    if (to <= from) to += 24 * 60;
    let probe = minuteOfDay;
    if (probe < from) probe += 24 * 60;
    if (probe >= from && probe < to) {
      return toKopecks(win.pricePerHour);
    }
  }
  return toKopecks(basePrice || 0);
}

function sliceKopecks(rateKopecks, minutes) {
  const product = rateKopecks * minutes;
  if (product % 60 !== 0) {
    const err = new Error('Тариф не делится на выбранный интервал без остатка');
    err.status = 400;
    throw err;
  }
  return product / 60;
}

export function priceSlotsKopecks({ slots, windows, basePrice, durationPackages }) {
  const totalMinutes = slots.reduce((sum, slot) => sum + slot.durationMinutes, 0);
  if (Array.isArray(durationPackages) && durationPackages.length && totalMinutes % 60 === 0) {
    const hours = totalMinutes / 60;
    const pack = durationPackages.find((row) => Number(row.hours) === hours && Number(row.price) > 0);
    if (pack && slots.length >= 1) {
      return toKopecks(pack.price);
    }
  }

  let total = 0;
  for (const slot of slots) {
    const start = timeToMinutes(slot.time);
    const rate = windowRateKopecks(windows, basePrice, start);
    total += sliceKopecks(rate, slot.durationMinutes);
  }
  return total;
}

export function extrasKopecks(extras, selectedAddOns, durationMinutes, guests) {
  if (!Array.isArray(selectedAddOns) || !selectedAddOns.length) return 0;
  const names = selectedAddOns.map((item) => String(item?.name || '').trim()).filter(Boolean);
  let total = 0;
  const hoursCeil = Math.max(1, Math.ceil(durationMinutes / 60));
  const people = Number.isInteger(Number(guests)) && Number(guests) > 0 ? Number(guests) : 1;
  for (const name of names) {
    const extra = extras.find((row) => String(row.name) === name);
    if (!extra) {
      const err = new Error('Дополнительная услуга не найдена');
      err.status = 400;
      throw err;
    }
    const unit = toKopecks(extra.price);
    if (extra.billing === 'per_hour') total += unit * hoursCeil;
    else if (extra.billing === 'per_person') total += unit * people;
    else total += unit;
  }
  return total;
}

export async function loadVenueTariff(client, venueId) {
  const venue = await client.query(
    `SELECT id, venue_kind, sport_type, base_price_per_hour, is_active
     FROM partner_venues WHERE id = $1`,
    [venueId],
  );
  if (!venue.rows.length || !venue.rows[0].is_active) {
    const err = new Error('Площадка не найдена');
    err.status = 404;
    throw err;
  }
  const [timeRules, durationRules, extras] = await Promise.all([
    client.query(
      'SELECT time_from, time_to, price_per_hour FROM partner_venue_time_prices WHERE venue_id = $1 ORDER BY id',
      [venueId],
    ),
    client.query(
      'SELECT hours, price FROM partner_venue_duration_prices WHERE venue_id = $1 ORDER BY id',
      [venueId],
    ),
    client.query(
      'SELECT name, price, billing FROM partner_venue_extras WHERE venue_id = $1 ORDER BY id',
      [venueId],
    ),
  ]);
  const row = venue.rows[0];
  return {
    venueKind: row.venue_kind,
    sportType: row.sport_type,
    basePrice: Number(row.base_price_per_hour) || 0,
    windows: timeRules.rows.map((item) => ({
      from: String(item.time_from).slice(0, 5),
      to: String(item.time_to).slice(0, 5),
      pricePerHour: Number(item.price_per_hour),
    })),
    durationPackages: durationRules.rows,
    extras: extras.rows,
  };
}

export async function quotePartnerVenueBooking(client, {
  venueId,
  time,
  durationMinutes,
  slots,
  guests,
  addOns,
}) {
  const tariff = await loadVenueTariff(client, venueId);
  const slotMinutes = categorySlotMinutes(tariff.venueKind);
  const selected = expandSelectedSlots({ time, durationMinutes, slots, slotMinutes });
  const duration = selected.reduce((sum, slot) => sum + slot.durationMinutes, 0);
  const base = priceSlotsKopecks({
    slots: selected,
    windows: tariff.windows,
    basePrice: tariff.basePrice,
    durationPackages: tariff.durationPackages,
  });
  const extras = extrasKopecks(tariff.extras, addOns, duration, guests);
  const totalKopecks = base + extras;
  return {
    slots: selected,
    durationMinutes: duration,
    time: selected[0].time,
    priceKopecks: totalKopecks,
    priceRubles: rublesIntFromKopecks(totalKopecks),
    slotMinutes,
  };
}

export function clientPriceKopecks(price) {
  if (price == null || price === '') return null;
  return toKopecks(price);
}

export function assertPriceConfirmed({ clientPrice, serverKopecks, priceConfirmed }) {
  if (clientPrice == null) return;
  if (clientPrice === serverKopecks) return;
  const err = new Error('Стоимость изменилась. Подтвердите новую сумму перед оплатой.');
  err.status = 409;
  err.code = PRICE_CHANGED_CODE;
  err.price = rublesIntFromKopecks(serverKopecks);
  err.previousPrice = kopecksToRublesNumber(clientPrice);
  err.priceConfirmed = Boolean(priceConfirmed);
  throw err;
}
