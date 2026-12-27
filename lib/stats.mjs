// Eigenschaften (Stats) mit deutschem Text und den Kennungen der Handelsseite, aus RePoE.
import path from 'node:path';
import { saeubere } from './katalog.mjs';
import { holeJson } from './netz.mjs';
import { baueWoerterbuch } from './texte.mjs';

const REPOE = 'https://repoe-fork.github.io/poe2';
const WOCHE = 7 * 24 * 3600_000;
const ARTEN = ['explicit', 'implicit', 'enchant', 'augment', 'fractured', 'desecrated', 'crafted', 'sanctum'];

const muster = (text) => saeubere(text).replace(/\{\d*(?::[^}]*)?\}/g, '#').replace(/\s*\n\s*/g, ' / ').trim();
const vergleich = (text) => muster(text).replace(/\+#/g, '#').toLowerCase();

/**
 * Liefert [{ art, de, en, ids, weitere }]. Gleiche Texte sind zusammengefasst: "ids" sind alle Kennungen
 * derselben Art (z. B. für den Gegenstand selbst und für den Charakter), "weitere" dieselbe Eigenschaft als
 * fraktionierter, entweihter oder gefertigter Mod. "de" ist null, wenn kein deutscher Text sicher passt.
 */
export function baueStats(englisch, deutsch) {
  const nachIds = new Map();
  for (const e of deutsch) { const k = e.ids.join('|'); if (!nachIds.has(k)) nachIds.set(k, e); }
  const nachText = new Map();
  for (const e of englisch) {
    if (!e.trade_stats) continue;
    const d = nachIds.get(e.ids.join('|'));
    for (const t of e.trade_stats) {
      if (!ARTEN.includes(t.type)) continue;
      // Ein Stat hat oft mehrere Fassungen (erhöht/verringert). Es zählt die, die auch die Handelsseite nennt.
      const n = e.English.findIndex((f) => vergleich(f.string) === vergleich(t.text));
      const f = n < 0 ? null : d?.German?.[n];
      const gleich = f && JSON.stringify(f.condition) === JSON.stringify(e.English[n].condition);
      const en = muster(t.text);
      const k = `${t.type}|${en.toLowerCase()}`;
      if (!nachText.has(k)) nachText.set(k, { art: t.type, de: null, en, ids: [], weitere: [] });
      const s = nachText.get(k);
      if (!s.ids.includes(t.id)) s.ids.push(t.id);
      if (gleich) s.de ??= muster(f.string);
      // Fassungen für genau einen Wert ohne Zahl im Text, z. B. "an additional Arrow" statt "# additional Arrows".
      e.English.forEach((x, i) => {
        const c = x.condition?.[0];
        if (i === n || e.ids.length !== 1 || !x.string || /\{/.test(x.string) || !en.includes('#') || typeof c?.min !== 'number' || c.min !== c.max) return;
        const g = d?.German?.[i];
        const passt = g && JSON.stringify(g.condition) === JSON.stringify(x.condition) && !/\{/.test(g.string);
        const fest = { en: muster(x.string), de: passt ? muster(g.string) : null, wert: c.min };
        if (!s.fest?.some((y) => y.en === fest.en)) (s.fest ??= []).push(fest);
      });
    }
  }
  for (const art of ['fractured', 'desecrated', 'crafted']) {
    for (const [k, s] of nachText) {
      const normal = s.art === art && nachText.get(`explicit|${s.en.toLowerCase()}`);
      if (normal) { normal.weitere.push(...s.ids); normal.de ??= s.de; nachText.delete(k); }
    }
  }
  return [...nachText.values()];
}

export class Stats {
  constructor(datenOrdner) { this.cache = path.join(datenOrdner, 'cache'); this.laufend = null; }

  #alles() {
    this.laufend ??= this.#lade().catch((e) => { this.laufend = null; throw e; });
    return this.laufend;
  }

  /** Liste für die Suche. */
  async alle() { return (await this.#alles()).liste; }

  /** Wörterbuch, um fertige Eigenschaften zu übersetzen. */
  async woerterbuch() { return (await this.#alles()).buch; }

  async #lade() {
    const hole = (pfad, name) => holeJson(`${REPOE}/${pfad}stat_translations/stat_descriptions.min.json`, { datei: path.join(this.cache, `${name}.json`), maxAlterMs: WOCHE });
    const [en, de] = await Promise.all([hole('', 'stats_en'), hole('German/', 'stats_de')]);
    if (!en.daten) throw new Error(`Liste der Eigenschaften nicht abrufbar: ${en.fehler}`);
    if (!de.daten) this.laufend = null; // ohne deutsche Texte beim nächsten Mal erneut versuchen
    return { liste: baueStats(en.daten, de.daten ?? []), buch: baueWoerterbuch(en.daten, de.daten ?? []) };
  }
}
