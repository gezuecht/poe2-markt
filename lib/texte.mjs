// Deutsche Texte: übersetzt fertige englische Eigenschaften und macht aus Stat-Werten lesbare Zeilen.
import { saeubere } from './katalog.mjs';

const ZAHL = /[+-]?\([+-]?\d+(?:\.\d+)?[-–][+-]?\d+(?:\.\d+)?\)|(?<![\w.])[+-]?\d+(?:\.\d+)?/g;
const MARKE_ODER_ZAHL = new RegExp(`[+-]?\\u0001(\\d+)\\u0001|${ZAHL.source}`, 'g');
const PLATZ = /\{(\d*)(?::([^}]*))?\}/g;
const zeilen = (t) => saeubere(t).replace(/\r/g, '').trim();
const deutscheZahl = (t) => t.replace(/(\d)\.(\d)/g, '$1,$2');
const NAME = '\u0002'; // steht im Muster für einen Namen, z. B. einer Fertigkeit
/** So stehen diese Satzanfänge in den deutschen Spieldaten; dahinter folgt eine gewöhnliche Eigenschaft. */
const IM_RADIUS = { small: 'Kleine Passive im Radius gewähren auch: ', notable: 'Bedeutende Passive im Radius gewähren auch: ' };
/** Nur als Zeile einzelner Fläschchen vorhanden (UniqueFlaskUsesNoCharges1 in den Mods), deshalb hier von Hand. */
const EINZELN = { 'requires no charge to use': 'Erfordert zur Nutzung keine Füllung' };

/** Zerlegt eine Vorlage mit {0} in Muster ("#") und merkt sich je Stelle den Platzhalter ("plaetze") oder die feste Zahl ("fest"). */
function muster(vorlage, istName = () => false) {
  const plaetze = [];
  const fest = [];
  const namen = [];
  let naechster = 0;
  // Platzhalter bekommen die Marke U+0001, damit sie nicht mit festen Zahlen verwechselt werden.
  const mitMarken = zeilen(vorlage).replace(PLATZ, (_, n) => { const i = n === '' ? naechster++ : Number(n); if (!istName(i)) return `\u0001${i}\u0001`; namen.push(i); return NAME; });
  const text = mitMarken.replace(MARKE_ODER_ZAHL, (t, n) => { plaetze.push(n === undefined ? null : Number(n)); fest.push(n === undefined ? t : null); return '#'; });
  return { text: text.toLowerCase(), plaetze, fest, namen };
}

/** Legt die deutschen Sätze einer RePoE-Datei zu den englischen: [{ ids, English, German, trade_stats }]. */
export function verbinde(englisch, deutsch) {
  const de = new Map();
  for (const e of deutsch) { const k = e.ids.join('|'); if (!de.has(k)) de.set(k, e.German); }
  return englisch.map((e) => ({ ...e, German: de.get(e.ids.join('|')) ?? null }));
}

/** Namen, die das Spiel in Sätze einsetzt: { regel: Map(englisch -> deutsch) }. Mehrdeutige Namen fehlen. */
export function namenslisten(englisch, deutsch) {
  const listen = {};
  for (const [regel, { type, values }] of Object.entries(englisch)) {
    if (type !== 'relational' || !values || !deutsch[regel]?.values) continue;
    const l = new Map();
    for (const [nr, en] of Object.entries(values)) {
      const de = deutsch[regel].values[nr];
      if (typeof en !== 'string' || typeof de !== 'string' || !en || !de) continue;
      const k = zeilen(en).toLowerCase();
      l.set(k, l.has(k) && l.get(k) !== zeilen(de) ? null : zeilen(de));
    }
    listen[regel] = l;
  }
  return listen;
}

const woertlich = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Wörterbuch von englischem Muster zu deutschen Vorlagen, eine je Satz fester Zahlen. "eintraege" kommen aus verbinde, "namen" aus namenslisten. */
export function baueWoerterbuch(eintraege, namen = {}) {
  const saetze = new Map();
  const mitNamen = new Map();
  for (const e of eintraege) {
    if (!e.German) continue;
    for (const f of e.English) {
      const g = e.German.find((x) => JSON.stringify(x.condition) === JSON.stringify(f.condition));
      if (!g || !f.string || !g.string) continue;
      const regel = (i) => f.index_handlers?.[i]?.find((r) => namen[r]);
      const m = muster(f.string, regel);
      // Manche deutschen Sätze in den Spieldaten sind veraltet und nennen andere Zahlen, die bleiben englisch.
      if (muster(g.string).fest.some((z) => z !== null && !m.fest.includes(z))) continue;
      const satz = { plaetze: m.plaetze, fest: m.fest, vorlage: zeilen(g.string) };
      if (!m.namen.length) {
        const l = saetze.get(m.text) ?? [];
        if (!l.some((x) => `${x.fest}` === `${m.fest}`)) saetze.set(m.text, [...l, satz]);
        continue;
      }
      const k = `${m.text}|${m.fest}|${m.namen.map(regel)}`;
      if (!mitNamen.has(k)) mitNamen.set(k, { ...satz, form: new RegExp(`^${woertlich(m.text).replaceAll(NAME, '(.+?)')}$`), namen: m.namen.map((i) => [i, namen[regel(i)]]) });
    }
  }
  return { saetze, mitNamen: [...mitNamen.values()] };
}

/** "+(30-40) to Spirit" -> "+(30-40) zu Wille"; null, wenn der Satz nicht im Wörterbuch steht. */
export function uebersetze(text, buch) {
  const sauber = zeilen(text);
  const zahlen = sauber.match(ZAHL) ?? [];
  const form = sauber.replace(ZAHL, '#').toLowerCase();
  const wert = new Map();
  // "50% chance" darf nicht den Satz für "25% chance" bekommen: Feste Zahlen müssen genau stimmen.
  const passt = (x) => x.plaetze.length === zahlen.length && x.fest.every((f, i) => f === null || f === zahlen[i]);
  let t = buch.saetze.get(form)?.find(passt);
  for (const v of t ? [] : buch.mitNamen) {
    if (!passt(v)) continue;
    const namen = v.form.exec(form)?.slice(1).map((n, i) => v.namen[i][1].get(n));
    if (!namen?.every(Boolean)) continue;
    t = v;
    namen.forEach((n, i) => wert.set(v.namen[i][0], n));
    break;
  }
  if (!t) {
    const radius = /^(small|notable) passive skills in radius also grant\s/i.exec(sauber);
    const rest = radius && uebersetze(sauber.slice(radius[0].length), buch);
    return rest ? IM_RADIUS[radius[1].toLowerCase()] + rest : EINZELN[form] ?? null;
  }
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
