// Stündliche Börsenhistorie von GGG (offiziell dokumentiert, "Currency Exchange").
// Jede abgeschlossene Stunde ändert sich nie mehr und wird deshalb nur einmal geladen.
import { mkdir, readFile, readdir, unlink } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { gunzip, gzip } from 'node:zlib';
import { USER_AGENT, mitGrenze, schreibeAtomar } from './netz.mjs';

const URL_BASIS = 'https://web.poecdn.com/api/currency-exchange/poe2';
const STUNDE = 3600;
const pack = promisify(gzip);
const entpack = promisify(gunzip);

export const BASIS = {
  divine: 'Metadata/Items/Currency/CurrencyModValues',
  chaos: 'Metadata/Items/Currency/CurrencyRerollRare',
  exalted: 'Metadata/Items/Currency/CurrencyAddModToRare',
};

/** Kompakte Zeile: [a, b, mengeA, mengeB, tief, hoch]; Kurse = b je 1 a. */
export function verdichte(maerkte) {
  const ligen = {};
  for (const m of maerkte) {
    const [a, b] = m.market_pair;
    const va = m.volume_traded?.[a];
    const vb = m.volume_traded?.[b];
    if (!(va > 0 && vb > 0)) continue; // kein Handel in dieser Stunde
    const mittel = vb / va;
    const kurse = [m.lowest_ratio, m.highest_ratio]
      .map((r) => r?.[b] / r?.[a]).filter((k) => Number.isFinite(k) && k > 0);
    (ligen[m.league] ??= []).push([
      a, b, va, vb, Math.min(mittel, ...kurse), Math.max(mittel, ...kurse),
    ]);
  }
  return ligen;
}

export class Boerse {
  constructor(datenOrdner, { stunden = 168, abruf = fetch } = {}) {
    this.ordner = path.join(datenOrdner, 'boerse');
    this.stunden = stunden;
    this.abruf = abruf;
    this.indizes = new Map();
    this.vorhanden = new Set();
    this.laeuft = null;
    this.fehler = null;
  }

  datei(t) { return path.join(this.ordner, `${t}.json.gz`); }

  async starte() {
    await mkdir(this.ordner, { recursive: true });
    const grenze = this.#neueste() - (this.stunden + 24) * STUNDE;
    for (const f of await readdir(this.ordner)) {
      const t = Number(/^(\d+)\.json\.gz$/.exec(f)?.[1]);
      if (!t) continue;
      if (t < grenze) await unlink(path.join(this.ordner, f));
      else this.vorhanden.add(t);
    }
  }

  // Erst 3 Minuten nach der vollen Stunde fragen, damit sie sicher veröffentlicht ist.
  #neueste() { return Math.floor((Date.now() / 1000 - 180) / STUNDE) * STUNDE - STUNDE; }

  #fenster() {
    const n = this.#neueste();
    return Array.from({ length: this.stunden }, (_, i) => n - i * STUNDE);
  }

  status() {
    const da = this.#fenster().filter((t) => this.vorhanden.has(t));
    return { geladen: da.length, gesamt: this.stunden, neueste: da[0] ? da[0] + STUNDE : null, laedt: Boolean(this.laeuft), fehler: this.fehler };
  }

  aktualisiere() {
    this.laeuft ??= this.#aktualisiere().finally(() => { this.laeuft = null; });
    return this.laeuft;
  }

  async #aktualisiere() {
    const offen = this.#fenster().filter((t) => !this.vorhanden.has(t));
    let fehlgeschlagen = 0;
    let letzter = null;
    await mitGrenze(offen, 4, async (t) => {
      if (fehlgeschlagen >= 6) return; // Dienst gestört: später erneut
      try {
        const r = await this.abruf(`${URL_BASIS}/${t}`, { headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(30000) });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const d = await r.json();
        if (d.next_change_id === t || !d.markets?.length) throw new Error('Stunde noch nicht veröffentlicht');
        const ligen = verdichte(d.markets);
        await schreibeAtomar(this.datei(t), await pack(JSON.stringify(ligen)));
        this.vorhanden.add(t);
        for (const [liga, p] of this.indizes) { const idx = await p; this.#trageEin(idx, t, ligen[liga] ?? []); }
      } catch (e) {
        fehlgeschlagen++;
        letzter = e.name === 'TimeoutError' ? 'Zeitüberschreitung' : e.message;
      }
    });
    this.fehler = fehlgeschlagen ? `${fehlgeschlagen} Stunde(n) nicht ladbar: ${letzter}` : null;
  }

  #trageEin(idx, t, zeilen) {
    if (idx.zeiten.has(t)) return;
    idx.zeiten.add(t);
    for (const [a, b, va, vb, tief, hoch] of zeilen) {
      const k = `${a}|${b}`;
      if (!idx.maerkte.has(k)) idx.maerkte.set(k, []);
      idx.maerkte.get(k).push([t, va, vb, tief, hoch]);
      idx.ids.add(a); idx.ids.add(b);
    }
  }

  index(liga) {
    if (!this.indizes.has(liga)) {
      const p = this.#baueIndex(liga);
      this.indizes.set(liga, p);
      p.catch(() => this.indizes.delete(liga));
    }
    return this.indizes.get(liga);
  }

  async #baueIndex(liga) {
    const idx = { maerkte: new Map(), ids: new Set(), zeiten: new Set() };
    const lies = async (t) => {
      try { return JSON.parse(await entpack(await readFile(this.datei(t))))[liga] ?? []; }
      catch { this.vorhanden.delete(t); return null; } // beschädigt: wird neu geladen
    };
    // Schleife, weil währenddessen neue Stunden dazukommen können.
    for (;;) {
      const fehlend = [...this.vorhanden].filter((t) => !idx.zeiten.has(t));
      if (!fehlend.length) return idx;
      await mitGrenze(fehlend, 8, async (t) => { const z = await lies(t); if (z) this.#trageEin(idx, t, z); });
    }
  }

  /** Stundenreihe: Kurs in `basis` je 1 `item`, älteste zuerst. */
  async reihe(liga, item, basis) {
    const idx = await this.index(liga);
    const seit = this.#neueste() - (this.stunden - 1) * STUNDE;
    const vor = (idx.maerkte.get(`${item}|${basis}`) ?? [])
      .map(([t, va, vb, tief, hoch]) => ({ t, preis: vb / va, tief, hoch, menge: va, gegen: vb }));
    const rueck = (idx.maerkte.get(`${basis}|${item}`) ?? [])
      .map(([t, va, vb, tief, hoch]) => ({ t, preis: va / vb, tief: 1 / hoch, hoch: 1 / tief, menge: vb, gegen: va }));
    return [...vor, ...rueck].filter((p) => p.t >= seit).sort((x, y) => x.t - y.t);
  }

  async findeId(liga, kandidaten) {
    const idx = await this.index(liga);
    return kandidaten.find((id) => idx.ids.has(id)) ?? null;
  }

  letzteStunde() { return this.#fenster().find((t) => this.vorhanden.has(t)) ?? null; }
}
