// Eigenschaften (Stats) mit deutschem Text und den Kennungen der Handelsseite, aus RePoE.
import path from 'node:path';
import { saeubere } from './katalog.mjs';
import { holeJson } from './netz.mjs';
import { baueWoerterbuch, namenslisten, verbinde } from './texte.mjs';

const REPOE = 'https://repoe-fork.github.io/poe2';
const WOCHE = 7 * 24 * 3600_000;
const ARTEN = ['explicit', 'implicit', 'enchant', 'augment', 'fractured', 'desecrated', 'crafted', 'sanctum'];

const muster = (text) => saeubere(text).replace(/\{\d*(?::[^}]*)?\}/g, '#').replace(/\s*\n\s*/g, ' / ').trim();
const vergleich = (text) => muster(text).replace(/\+#/g, '#').toLowerCase();

const gleich = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const plaetze = (text) => (text.match(/\{\d*/g) ?? []).sort();
const ohneMinus = (regeln = []) => regeln.map((l) => l.filter((r) => r !== 'negate'));

/**
 * Wie sich die Zahl einer anderen Fassung zur Zahl der Handelsseite verhält: 1 gleich (Mehrzahl), -1 umgekehrt (verringert),
 * null ohne Zahl ("Loads an additional bolt" und "Loads 2 additional bolts"), undefined nicht vergleichbar.
 */
function verhaeltnis(haupt, x) {
  if (!gleich(haupt.condition?.slice(1), x.condition?.slice(1))) return undefined;
  const c = haupt.condition?.[0];
  if (!/\{/.test(haupt.string)) return c?.min === 1 && c.max === 1 && x.condition[0]?.min === 2 ? null : undefined;
  // Steht der erste Wert nicht im Text, wählt er etwas aus (z. B. wessen Juwel es ist): Das ist eine andere Eigenschaft.
  if (!/\{0?[:}]/.test(haupt.string) || !gleich(plaetze(haupt.string), plaetze(x.string)) || !gleich(ohneMinus(haupt.index_handlers), ohneMinus(x.index_handlers))) return undefined;
  const minus = (f) => (f.index_handlers ?? []).some((l) => l.includes('negate'));
  if (minus(haupt) !== minus(x)) return -1;
  return x.condition?.[0]?.min > 0 ? 1 : undefined; // manche "verringert" sind in den Daten nicht als Minus vermerkt, die erkennt der Item-Leser am Wort
}

/**
 * Liefert [{ art, de, en, ids, weitere }]. Gleiche Texte sind zusammengefasst: "ids" sind alle Kennungen
 * derselben Art (z. B. für den Gegenstand selbst und für den Charakter), "weitere" dieselbe Eigenschaft als
 * fraktionierter, entweihter oder gefertigter Mod. "de" ist null, wenn kein deutscher Text sicher passt.
 * "fest" und "formen" sind weitere Schreibweisen auf Gegenständen. "eintraege" kommen aus verbinde.
 */
export function baueStats(eintraege) {
  const nachText = new Map();
  const nachId = new Map();
  for (const e of eintraege) {
    if (!e.trade_stats) continue;
    const deutsch = (i) => { const g = e.German?.[i]; return g?.string && gleich(g.condition, e.English[i].condition) ? muster(g.string) : null; };
    // Neue Kennungen zuerst: Steht der Text danach als eigene Eigenschaft da, gehört eine schon bekannte Kennung mit dazu.
    for (const t of [...e.trade_stats].sort((a, b) => nachId.has(a.id) - nachId.has(b.id))) {
      if (!ARTEN.includes(t.type)) continue;
      // Ein Stat hat oft mehrere Fassungen (erhöht/verringert). Es zählt die, die auch die Handelsseite nennt.
      const n = e.English.findIndex((f) => vergleich(f.string) === vergleich(t.text));
      const en = muster(t.text);
      const k = `${t.type}|${en.toLowerCase()}`;
      const form = (f) => { if (vergleich(f.en) !== vergleich(s.en) && !s.formen?.some((y) => vergleich(y.en) === vergleich(f.en))) (s.formen ??= []).push(f); };
      let s = nachId.get(t.id);
      if (s && s.en.toLowerCase() !== en.toLowerCase() && !nachText.has(k)) form({ en, de: n < 0 ? null : deutsch(n), mal: 1 }); // auf Tafeln heißt es "in der Karte" statt "im Gebiet"
      else {
        if (!nachText.has(k)) nachText.set(k, { art: t.type, de: null, en, ids: [], weitere: [] });
        s = nachText.get(k);
        if (!s.ids.includes(t.id)) s.ids.push(t.id);
        nachId.set(t.id, s);
        if (n >= 0) s.de ??= deutsch(n);
      }
      // Fassungen für genau einen Wert ohne Zahl im Text, z. B. "an additional Arrow" statt "# additional Arrows".
      e.English.forEach((x, i) => {
        const c = x.condition?.[0];
        if (i === n || !x.string) return;
        if (/\{/.test(x.string)) {
          const mal = n < 0 ? undefined : verhaeltnis(e.English[n], x);
          if (mal !== undefined) form({ en: muster(x.string), de: deutsch(i), mal });
          return;
        }
        if (e.ids.length !== 1 || !en.includes('#') || typeof c?.min !== 'number' || c.min !== c.max) return;
        const de = deutsch(i);
        const fest = { en: muster(x.string), de: de?.includes('#') ? null : de, wert: c.min };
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
    const hole = (pfad, name) => holeJson(`${REPOE}/${pfad}.min.json`, { datei: path.join(this.cache, `${name}.json`), maxAlterMs: WOCHE });
    const paar = (pfad, name) => Promise.all([hole(pfad, `${name}_en`), hole(`German/${pfad}`, `${name}_de`)]);
    const [haupt, tafeln, relikte, namen] = await Promise.all([paar('stat_translations/stat_descriptions', 'stats'), paar('stat_translations/tablet_stat_descriptions', 'stats_tafeln'),
      paar('stat_translations/sanctum_relic_stat_descriptions', 'stats_relikte'), paar('stat_value_handlers', 'satznamen')]);
    if (!haupt[0].daten) throw new Error(`Liste der Eigenschaften nicht abrufbar: ${haupt[0].fehler}`);
    if ([haupt, tafeln, relikte, namen].flat().some((r) => !r.daten)) this.laufend = null; // was fehlt, beim nächsten Mal erneut versuchen
    const [h, t, r] = [haupt, tafeln, relikte].map(([en, de]) => verbinde(en.daten ?? [], de.daten ?? []));
    // Die Handelsseite nennt bei Tafeln deren eigenen Text, auf allen anderen Gegenständen gilt der allgemeine.
    return { liste: baueStats([...t, ...h, ...r]), buch: baueWoerterbuch([...h, ...t, ...r], namenslisten(namen[0].daten ?? {}, namen[1].daten ?? {})) };
  }
}
