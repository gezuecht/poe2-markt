// Deutsche Texte: übersetzt fertige englische Eigenschaften und macht aus Stat-Werten lesbare Zeilen.
import { saeubere } from './katalog.mjs';

const ZAHL = /[+-]?\([+-]?\d+(?:\.\d+)?[-–][+-]?\d+(?:\.\d+)?\)|(?<![\w.])[+-]?\d+(?:\.\d+)?/g;
const MARKE_ODER_ZAHL = new RegExp(`[+-]?\\u0001(\\d+)\\u0001|${ZAHL.source}`, 'g');
const PLATZ = /\{(\d*)(?::([^}]*))?\}/g;
const zeilen = (t) => saeubere(t).replace(/\r/g, '').trim();
const deutscheZahl = (t) => t.replace(/(\d)\.(\d)/g, '$1,$2');

/** Zerlegt eine Vorlage mit {0} in Muster ("#") und merkt sich, welcher Platzhalter an welcher Stelle steht. */
function muster(vorlage) {
  const plaetze = [];
  let naechster = 0;
  // Platzhalter bekommen die Marke U+0001, damit sie nicht mit festen Zahlen verwechselt werden.
  const mitMarken = zeilen(vorlage).replace(PLATZ, (_, n) => `\u0001${n === '' ? naechster++ : n}\u0001`);
  const text = mitMarken.replace(MARKE_ODER_ZAHL, (_t, n) => { plaetze.push(n === undefined ? null : Number(n)); return '#'; });
  return { text: text.toLowerCase(), plaetze };
}

/** Wörterbuch von englischem Muster zu deutscher Vorlage. */
export function baueWoerterbuch(englisch, deutsch) {
  const de = new Map();
  for (const e of deutsch) { const k = e.ids.join('|'); if (!de.has(k)) de.set(k, e); }
  const buch = new Map();
  for (const e of englisch) {
    const d = de.get(e.ids.join('|'));
    if (!d) continue;
    for (const f of e.English) {
      const g = d.German.find((x) => JSON.stringify(x.condition) === JSON.stringify(f.condition));
      if (!g || !f.string || !g.string) continue;
      const m = muster(f.string);
      if (!buch.has(m.text)) buch.set(m.text, { plaetze: m.plaetze, vorlage: zeilen(g.string) });
    }
  }
  return buch;
}

/** "+(30-40) to Spirit" -> "+(30-40) zu Wille"; null, wenn der Satz nicht im Wörterbuch steht. */
export function uebersetze(text, buch) {
  const sauber = zeilen(text);
  const zahlen = sauber.match(ZAHL) ?? [];
  const t = buch.get(sauber.replace(ZAHL, '#').toLowerCase());
  if (!t || t.plaetze.length !== zahlen.length) return null;
  const wert = new Map();
  t.plaetze.forEach((n, i) => { if (n !== null) wert.set(n, zahlen[i]); });
  let fehlt = false;
  let naechster = 0;
  const de = t.vorlage.replace(PLATZ, (_, n) => { const w = wert.get(n === '' ? naechster++ : Number(n)); if (w === undefined) fehlt = true; return deutscheZahl(w ?? ''); });
  return fehlt ? null : de.replace(/\+\+/g, '+');
}

/** Wendet eine Rechenregel aus RePoE an; null, wenn sie keine Zahl ergibt. */
function rechne(v, regel) {
  if (regel?.type === 'noop') return v;
  if (regel?.type !== 'int') return null;
  const w = (v * (regel.multiplier ?? 1)) / (regel.divisor ?? 1) + (regel.addend ?? 0);
  return regel.precision === undefined ? w : Number(w.toFixed(regel.precision));
}

export class Satzbau {
  /** Listen in Reihenfolge des Vorrangs; "sprache" ist der Schlüssel der Fassungen, z. B. German. */
  constructor(listen, sprache, regeln) {
    this.regeln = regeln;
    this.sprache = sprache;
    this.nachStat = new Map();
    listen.forEach((l, rang) => l.forEach((e) => e.ids.forEach((id) => { if (!this.nachStat.has(id)) this.nachStat.set(id, { e, rang }); })));
  }

  /** { stat: wert } -> { texte, fehlen }. "fehlen" nennt Stats ohne verwendbaren Text. */
  schreibe(stats) {
    const texte = [];
    const fehlen = [];
    const fertig = new Set();
    for (const id of Object.keys(stats)) {
      const e = this.nachStat.get(id)?.e;
      if (!e) { fehlen.push(id); continue; }
      if (fertig.has(e)) continue;
      fertig.add(e);
      const werte = e.ids.map((i) => stats[i] ?? 0);
      const f = e[this.sprache].find((x) => x.condition.every((c, i) => {
        const drin = (c.min === undefined || c.min === null || werte[i] >= c.min) && (c.max === undefined || c.max === null || werte[i] <= c.max);
        return c.negated ? !drin : drin;
      }));
      if (!f) { fehlen.push(id); continue; }
      if (!f.string) continue; // absichtlich unsichtbar
      let kaputt = false;
      let naechster = 0;
      const text = f.string.replace(PLATZ, (_, n) => {
        const i = n === '' ? naechster++ : Number(n);
        let v = werte[i];
        for (const r of f.index_handlers[i] ?? []) v = v === null ? null : rechne(v, this.regeln[r]);
        if (v === null || !Number.isFinite(v)) { kaputt = true; return ''; }
        const s = String(Math.round(v * 100) / 100).replace('.', this.sprache === 'German' ? ',' : '.');
        return f.format[i] === '+#' && v > 0 ? `+${s}` : s;
      });
      if (kaputt) fehlen.push(id); else texte.push(...zeilen(text).split('\n').map((x) => x.trim()).filter(Boolean));
    }
    return { texte, fehlen };
  }
}
