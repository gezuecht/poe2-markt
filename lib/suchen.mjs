import path from 'node:path';
import { pruefeMaske } from '../public/suche.js';
import { Liste } from './liste.mjs';

/** Gespeicherte Suchen: { name, maske }. Gleicher Name ersetzt die alte Suche. */
export class Suchen extends Liste {
  constructor(datenOrdner) { super(path.join(datenOrdner, 'suchen.json')); }

  async setze(e) {
    const name = typeof e?.name === 'string' ? e.name.trim() : '';
    if (!name || name.length > 60) throw new Error('Bitte einen Namen mit höchstens 60 Zeichen eingeben.');
    return this.setzeEintrag({ name, maske: pruefeMaske(e.maske) }, (a, b) => a.name === b.name);
  }

  entferne(name) { return this.aendere((l) => l.filter((x) => x.name !== name)); }
}
