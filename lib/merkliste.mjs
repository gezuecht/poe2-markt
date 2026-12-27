import path from 'node:path';
import { Liste } from './liste.mjs';

const WAEHRUNGEN = ['divine', 'exalted', 'chaos'];

export function pruefeEintrag(e) {
  const text = (v, max) => typeof v === 'string' && v.length > 0 && v.length <= max;
  if (!e || !text(e.key, 200) || !text(e.liga, 100) || !text(e.name, 200)) throw new Error('Ungültiger Eintrag');
  const sauber = { key: e.key, liga: e.liga, name: e.name, ziel: null, richtung: 'unter', waehrung: 'divine' };
  if (e.ziel !== null && e.ziel !== undefined) {
    if (typeof e.ziel !== 'number' || !Number.isFinite(e.ziel) || e.ziel <= 0) throw new Error('Wunschpreis muss größer als 0 sein');
    if (!['unter', 'ueber'].includes(e.richtung)) throw new Error('Ungültige Richtung');
    if (!WAEHRUNGEN.includes(e.waehrung)) throw new Error('Ungültige Währung');
    Object.assign(sauber, { ziel: e.ziel, richtung: e.richtung, waehrung: e.waehrung });
  }
  return sauber;
}

export class Merkliste extends Liste {
  constructor(datenOrdner) { super(path.join(datenOrdner, 'merkliste.json')); }

  setze(eintrag) { return this.setzeEintrag(pruefeEintrag(eintrag), (a, b) => a.key === b.key && a.liga === b.liga); }

  entferne(liga, key) { return this.aendere((l) => l.filter((x) => !(x.key === key && x.liga === liga))); }
}
