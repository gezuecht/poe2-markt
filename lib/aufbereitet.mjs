// Spieldaten von RePoE, einmal aufbereitet und eine Woche lang auf der Platte behalten.
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { saeubere } from './katalog.mjs';
import { USER_AGENT, schreibeAtomar } from './netz.mjs';

export const REPOE = 'https://repoe-fork.github.io/poe2';
const WOCHE = 7 * 24 * 3600_000;

export const klartext = (t) => saeubere(t ?? '').replace(/\r/g, '').replace(/<[^>]*>\{([^}]*)\}/g, '$1').trim();
export const bildadresse = (pfad) => (pfad ? `${REPOE}/${pfad.replace(/\.dds$/, '.webp').split('/').map(encodeURIComponent).join('/')}` : null);

export class Aufbereitet {
  /** "baue" bekommt eine Funktion, die RePoE-Dateien lädt. Die Fassung erhöhen, wenn sich der Aufbau der Ausgabe ändert. */
  constructor(datenOrdner, name, fassung, baue, abruf = fetch) {
    this.name = name;
    this.datei = path.join(datenOrdner, 'cache', `${name}_${fassung}.json`);
    this.baue = baue;
    this.abruf = abruf;
    this.laufend = null;
    this.bis = 0;
  }

  alle() {
    if (this.laufend && Date.now() > this.bis) this.laufend = null;
    this.laufend ??= this.#lade().catch((e) => { this.laufend = null; throw e; });
    return this.laufend;
  }

  async #lade() {
    this.bis = Infinity; // solange geladen wird, warten alle auf denselben Lauf
    let alt = null;
    try { alt = JSON.parse(await readFile(this.datei, 'utf8')); } catch { /* noch nicht aufbereitet */ }
    if (alt && Date.now() - alt.geholt < WOCHE) { this.bis = alt.geholt + WOCHE; return alt.daten; }
    const hole = async (pfad) => {
      const r = await this.abruf(`${REPOE}/${pfad}.min.json`, { headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(90000) });
      if (!r.ok) throw new Error(`Spieldaten nicht abrufbar (${pfad}: HTTP ${r.status})`);
      return r.json();
    };
    try {
      const daten = await this.baue(hole);
      const geholt = Date.now();
      await schreibeAtomar(this.datei, JSON.stringify({ geholt, daten }));
      this.bis = geholt + WOCHE;
      return daten;
    } catch (e) {
      if (!alt) throw e;
      console.error(`${this.name}: nutze älteren Stand,`, e.message);
      this.bis = Date.now() + 3600_000;
      return alt.daten;
    }
  }
}
