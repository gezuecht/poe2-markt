import { handelsadresse } from './handel.js';
import { GEBIET, SPRACHE, T } from './sprache.js';
export const EINHEITEN = { divine: 'Div', exalted: 'Ex', chaos: 'Chaos' };

/** Lange deutsche Namen dürfen an einer Wortfuge umbrechen: Dornen-gestrüpp statt Dornengestrüp-p. */
const FUGE = /(?<=\p{L}{3})(brechen|brecher|hammer|explosion|pfeil|ketten|schädel|beschwörung|empfindlich|teleportation|trächtigung|tierungs|sierungs|bolzen|durch|bohrende|granate|geschwindig|keits|verschlinger|balliste|kaskade|regulierung|schmetternde|extraktion|falle|gestrüpp)/gu;
export const weich = (name) => name.replace(/\p{L}{12,}/gu, (wort) => wort.replace(FUGE, '\u00AD$1'));

export function zahl(z) {
  if (!Number.isFinite(z)) return '–';
  const b = Math.abs(z);
  if (b > 0 && b < 1) return z.toLocaleString(GEBIET, { maximumSignificantDigits: 3 });
  const stellen = b >= 100 ? 0 : b >= 10 ? 1 : 2;
  return z.toLocaleString(GEBIET, { maximumFractionDigits: stellen, useGrouping: 'always' });
}

/** Rechnet einen Divine-Preis um; "auto" nimmt die gröbste Währung, die mindestens 1 ergibt. */
export function umgerechnet(divine, einheit, kurse) {
  let e = einheit;
  if (e === 'auto') {
    e = divine >= 1 ? 'divine' : kurse.chaos && divine * kurse.chaos >= 1 ? 'chaos' : kurse.exalted ? 'exalted' : 'divine';
  }
  return { wert: kurse[e] ? divine * kurse[e] : NaN, einheit: e };
}

export function preisText(divine, einheit, kurse) {
  const p = umgerechnet(divine, einheit, kurse);
  return `${zahl(p.wert)} ${EINHEITEN[p.einheit]}`;
}

export function prozent(z) {
  if (!Number.isFinite(z)) return '–';
  const s = z.toLocaleString(GEBIET, { maximumFractionDigits: Math.abs(z) >= 10 ? 0 : 1 });
  return `${z > 0 ? '+' : ''}${s}${SPRACHE === 'en' ? '' : ' '}%`;
}

export const uhrzeit = (ms) => new Date(ms).toLocaleTimeString(GEBIET, { hour: '2-digit', minute: '2-digit' });

/** [Hauptname, Nebenname]: deutsch mit dem englischen Namen daneben, auf Englisch nur der englische. */
export const namen = (i, sprache = SPRACHE) => (sprache === 'en' || !i.de || i.de === i.name ? [i.name, null] : [i.de, i.name]);

const ZUSATZ = { Rare: 'Selten', Magic: 'Magisch' };
/** Zusatz aus der Preisliste, zum Beispiel "verderbt". */
export const zusatzText = (i) => (i.zusatz ?? '').split(', ').map((x) => (x === 'verderbt' ? T('verderbt') : SPRACHE === 'de' ? ZUSATZ[x] ?? x : x)).join(', ');

const normal = (t) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ß/g, 'ss').replace(/[^a-z0-9]+/g, ' ').trim();

export const suchtext = (item) => normal([item.name, item.de, item.basis, item.basisDe, item.zusatz].filter(Boolean).join(' '));

/** Alle Suchwörter müssen vorkommen, Reihenfolge egal. */
export function passt(text, suche) {
  return normal(suche).split(' ').every((wort) => text.includes(wort));
}

/** true = Wunschpreis erreicht, false = nicht erreicht, null = nicht prüfbar. */
export function erreicht(eintrag, item, kurse) {
  if (eintrag.ziel === null || !item || !kurse[eintrag.waehrung]) return null;
  const jetzt = item.preis * kurse[eintrag.waehrung];
  return eintrag.richtung === 'unter' ? jetzt <= eintrag.ziel : jetzt >= eintrag.ziel;
}

export function handelslink(liga, item) {
  const query = { status: { option: 'securable' }, type: item.basis ?? item.name };
  if (item.basis) query.name = item.name;
  const filters = {};
  if (item.verderbt) filters.misc_filters = { filters: { corrupted: { option: 'true' } } };
  const seltenheit = /^(normal|magic|rare)\b/i.exec(item.zusatz ?? '')?.[1];
  if (!item.basis && seltenheit) filters.type_filters = { filters: { rarity: { option: seltenheit.toLowerCase() } } };
  if (Object.keys(filters).length) query.filters = filters;
  return handelsadresse(liga, { query, sort: { price: 'asc' } });
}
