// Grundlage des Lootfilters: NeverSinks Filter für Path of Exile 2 (MIT-Lizenz, siehe lizenzen/NeverSink.txt).
// Die App bringt eine Fassung mit und sieht höchstens einmal am Tag nach, ob es auf GitHub eine neuere gibt.
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { ANKER } from '../public/lootregeln.js';
import { USER_AGENT, schreibeAtomar } from './netz.mjs';

export const STUFEN = ['0-SOFT', '1-REGULAR', '2-SEMI-STRICT', '3-STRICT', '4-VERY-STRICT', '5-UBER-STRICT', '6-UBER-PLUS-STRICT'];
const adresse = (stufe) => `https://raw.githubusercontent.com/NeverSinkDev/NeverSink-Filter-for-PoE2/main/${encodeURIComponent(`NeverSink's filter 2 - ${stufe}.filter`)}`;
const ZEILE = /^(?!Import|CustomAlertSound)[A-Z][A-Za-z]+( [^\r\n]*)?$/; // nichts, was andere Dateien nachlädt
const TAG = 24 * 3600_000;

/**
 * Alle Strengen haben dieselben Regeln in derselben Reihenfolge; was in einer Stufe nicht gilt, ist auskommentiert.
 * Ergebnis je Regel: Art und Rang laut NeverSink, je Stufe ein Zeichen (S zeigen, H verstecken, - aus) und die Zeilen.
 * Sieht der Filter unerwartet aus, gibt es einen Fehler statt halber Regeln.
 */
export function zerlege(texte) {
  if (texte.length !== STUFEN.length) throw new Error('NeverSink: Es fehlen Stufen');
  const version = /^# VERSION:\s+(\S+)/m.exec(texte[0])?.[1];
  const jeStufe = texte.map((text, nr) => {
    if (!version || /^# VERSION:\s+(\S+)/m.exec(text)?.[1] !== version || !text.includes(`# TYPE:     ${STUFEN[nr]}`)) throw new Error('NeverSink: Kopf der Datei passt nicht');
    const l = [];
    let r = null;
    for (const roh of text.split(/\r?\n/)) {
      const m = /^(#?)(Show|Hide)\b.*?\$type->(\S+) \$tier->(\S+)/.exec(roh);
      if (m) { l.push(r = { typ: m[3], rang: m[4], zeichen: m[1] ? '-' : m[2][0], zeilen: [] }); continue; }
      if (/^\s*(Show|Hide|Minimal)\b/.test(roh)) throw new Error('NeverSink: Regel ohne Kennzeichen');
      const z = roh.replace(/^#/, '').trim();
      if (!z) { r = null; continue; }
      if (!r) { if (!roh.startsWith('#')) throw new Error('NeverSink: Zeile ohne Regel'); continue; }
      if (r.zeichen === '-') continue;
      if (roh.startsWith('#')) continue;
      if (!ZEILE.test(z)) throw new Error(`NeverSink: Zeile nicht erlaubt: ${z.slice(0, 60)}`);
      r.zeilen.push(z);
    }
    return l;
  });
  const folge = (l) => l.map((r) => `${r.typ} ${r.rang}`);
  const soll = folge(jeStufe[0]);
  if (jeStufe.some((l) => folge(l).join('\n') !== soll.join('\n')) || new Set(soll).size !== soll.length) throw new Error('NeverSink: Die Stufen passen nicht zueinander');
  const fehlt = ANKER.find((a) => !soll.includes(a));
  if (fehlt) throw new Error(`NeverSink: Regel fehlt: ${fehlt}`);
  const regeln = soll.flatMap((_, i) => {
    const je = jeStufe.map((l) => l[i]);
    if (je.every((r) => r.zeichen === '-') && !ANKER.includes(soll[i])) return [];
    const fassungen = [];
    const welche = je.map((r) => { if (r.zeichen === '-') return 0; const text = r.zeilen.join('\n'); if (!fassungen.includes(text)) fassungen.push(text); return fassungen.indexOf(text); });
    return [{ typ: je[0].typ, rang: je[0].rang, je: je.map((r) => r.zeichen).join(''), ...(fassungen.length > 1 ? { welche } : {}), zeilen: fassungen.map((t) => t.split('\n')) }];
  });
  return { version, regeln };
}

const neuer = (a, b) => a.localeCompare(b, 'en', { numeric: true }) > 0;
const lies = async (datei) => JSON.parse(await readFile(datei, 'utf8'));

export async function hole(abruf = fetch, bisher = null) {
  const lade = async (stufe) => {
    const r = await abruf(adresse(stufe), { headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(20000) });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return r.text();
  };
  const erste = await lade(STUFEN[0]);
  if (bisher && !neuer(/^# VERSION:\s+(\S+)/m.exec(erste)?.[1] ?? '', bisher)) return null; // nichts Neues, der Rest kann bleiben
  return zerlege([erste, ...await Promise.all(STUFEN.slice(1).map(lade))]);
}

export class NeverSink {
  constructor(datenOrdner, { abruf = fetch, mitgeliefert = new URL('./neversink.json', import.meta.url) } = {}) {
    Object.assign(this, { datei: path.join(datenOrdner, 'cache', 'neversink.json'), abruf, mitgeliefert, bis: 0, beste: null, lauf: null });
  }

  /** Die neueste vorhandene Fassung, sofort. Nachgesehen wird nebenher; eine neue gilt ab dem nächsten Aufruf. */
  async stand() {
    if (!this.beste) {
      const [mit, geladen] = await Promise.all([lies(this.mitgeliefert), lies(this.datei).catch(() => null)]);
      const taugt = geladen?.version && Array.isArray(geladen.regeln) && ANKER.every((a) => geladen.regeln.some((r) => `${r.typ} ${r.rang}` === a));
      this.beste = taugt && neuer(geladen.version, mit.version) ? geladen : mit;
    }
    if (Date.now() > this.bis) { this.bis = Date.now() + TAG; this.lauf = this.#siehNach(); }
    return this.beste;
  }

  async #siehNach() {
    try {
      const neu = await hole(this.abruf, this.beste.version);
      if (neu) { this.beste = neu; await schreibeAtomar(this.datei, JSON.stringify(neu)); }
    } catch { this.bis = Date.now() + 3600_000; } // kein Netz oder unbekannter Aufbau: die bisherige Fassung gilt weiter
  }
}
