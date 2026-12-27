// Kleine Liste als JSON-Datei: Schreibvorgänge nacheinander und atomar.
import { readFile, rename } from 'node:fs/promises';
import { schreibeAtomar } from './netz.mjs';

export class Liste {
  constructor(datei) {
    this.datei = datei;
    this.kette = Promise.resolve();
  }

  async alle() {
    let roh;
    try { roh = await readFile(this.datei, 'utf8'); }
    catch (e) { if (e.code === 'ENOENT') return []; throw e; }
    try { return JSON.parse(roh); }
    catch {
      await rename(this.datei, `${this.datei}.defekt-${Date.now()}`); // nie stillschweigend überschreiben
      return [];
    }
  }

  aendere(f) {
    const lauf = this.kette.then(async () => {
      const neu = f(await this.alle());
      await schreibeAtomar(this.datei, JSON.stringify(neu, null, 2));
      return neu;
    });
    this.kette = lauf.catch(() => {});
    return lauf;
  }

  /** Ersetzt den gleichen Eintrag oder hängt ihn an. */
  setzeEintrag(e, gleich) {
    return this.aendere((l) => (l.some((x) => gleich(x, e)) ? l.map((x) => (gleich(x, e) ? e : x)) : [...l, e]));
  }
}
