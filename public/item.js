// Liest Gegenstände, die im Spiel mit Strg+C (oder Strg+Alt+C) kopiert wurden, deutsch oder englisch. Reine Logik.
import { T, statText } from './sprache.js';
import { artZuKlasse, leereMaske, wertebereich } from './suche.js';

const SELTENHEIT = { normal: 'normal', magic: 'magic', magisch: 'magic', rare: 'rare', selten: 'rare', unique: 'unique', einzigartig: 'unique' };
/** Kopfzeilen "Name: Wert" in beiden Sprachen. */
const FELDER = {
  'item class': 'klasse', gegenstandsklasse: 'klasse', rarity: 'seltenheit', seltenheit: 'seltenheit', 'item level': 'stufe', gegenstandsstufe: 'stufe',
  quality: 'qualitaet', qualität: 'qualitaet', 'physical damage': 'phys', 'physischer schaden': 'phys', 'elemental damage': 'ele', elementarschaden: 'ele',
  'lightning damage': 'ele', blitzschaden: 'ele', 'cold damage': 'ele', kälteschaden: 'ele', 'fire damage': 'ele', feuerschaden: 'ele', 'chaos damage': 'chaos', chaosschaden: 'chaos',
  'critical hit chance': 'crit', 'kritische trefferchance': 'crit', 'attacks per second': 'aps', 'angriffe pro sekunde': 'aps', armour: 'ruestung', rüstung: 'ruestung',
  'evasion rating': 'ausweichen', ausweichwert: 'ausweichen', 'energy shield': 'schild', energieschild: 'schild', 'runic ward': 'runenschutz', runenschutz: 'runenschutz', 'block chance': 'block', blockchance: 'block',
  spirit: 'spirit', wille: 'spirit', sockets: 'fassungen', fassungen: 'fassungen', requires: 'bedarf', erfordert: 'bedarf',
};
const HERKUNFT = { implicit: 'implicit', rune: 'augment', 'added rune': 'augment', enchant: 'enchant', crafted: 'explicit', fractured: 'explicit', desecrated: 'explicit' };

/** "1,043" und "1.043" sind tausend, "5.00" und "5,00" fünf. */
export const liesWert = (t) => Number(t.replace(/[.,](?=\d{3}(?!\d))/g, '').replace(',', '.'));
const zahlenIn = (t) => (t.match(/\d[\d.,]*/g) ?? []).map((x) => liesWert(x.replace(/[.,]$/, '')));
/** Summe der Durchschnitte aller Schadensangaben: "27-36 (fire), 9-13 (cold)". */
const schaden = (t) => [...t.matchAll(/(\d[\d.,]*)\s*[-–]\s*(\d[\d.,]*)/g)].reduce((s, m) => s + (liesWert(m[1]) + liesWert(m[2].replace(/[.,]$/, ''))) / 2, 0);
const rund = (z) => Math.round(z * 100) / 100;

const ZAHL = /[+-]?\d+(?:[.,]\d+)?/g;
const geruest = (t) => t.toLowerCase().replace(/[+-]?#/g, '#').replace(ZAHL, '#').replace(/\s+/g, ' ').trim();

/** Nachschlagetabelle aus der Liste der Eigenschaften; einmal bauen, oft benutzen. */
export function baueStatIndex(stats) {
  const index = new Map();
  for (const s of stats) {
    const texte = [[s.en], [s.de], ...(s.fest ?? []).flatMap((f) => [[f.en, { fest: f.wert }], [f.de, { fest: f.wert }]]), ...(s.formen ?? []).flatMap((f) => [[f.en, f], [f.de, f]])].filter(([t]) => t);
    for (const [text, { fest, mal = 1 } = {}] of texte) {
      const k = geruest(text);
      if (!index.has(k)) index.set(k, []);
      // Feste Zahlen im Text (z. B. "pro 10 Geschick") müssen genau stimmen, "#" ist der veränderliche Wert.
      index.get(k).push({ s, fest, mal, plaetze: (text.match(/[+-]?#|[+-]?\d+(?:[.,]\d+)?/g) ?? []).map((x) => (x.includes('#') ? null : liesWert(x))) });
    }
  }
  return index;
}

/** So steht eine entweihte Eigenschaft auf dem Gegenstand, solange sie noch nicht enthüllt ist. */
const VERDECKT = /^(?:Desecrated (?:Prefix|Suffix)|Entweihtes (?:Präfix|Suffix))$/i;
const GEGENTEIL = [[/\breduced\b/i, 'increased'], [/\bless\b/i, 'more'], [/verringert/i, 'erhöht'], [/verkürzt/i, 'verlängert'], [/\bweniger\b/i, 'mehr']];

export function findeStat(zeile, art, index) {
  const suche = (text) => {
    const werte = (text.match(ZAHL) ?? []).map(liesWert);
    const passend = (index.get(geruest(text)) ?? []).filter(({ plaetze }) => plaetze.length === werte.length && plaetze.every((p, i) => p === null || p === werte[i]));
    const wahl = passend.find((x) => x.s.art === art) ?? passend.find((x) => x.s.art === 'explicit') ?? passend[0];
    if (!wahl) return null;
    const eigene = werte.filter((_, i) => wahl.plaetze[i] === null);
    return { stat: wahl.s, wert: wahl.fest ?? (eigene.length && wahl.mal ? rund((wahl.mal * eigene.reduce((a, b) => a + b, 0)) / eigene.length) : null) };
  };
  const direkt = suche(zeile);
  if (direkt) return direkt;
  for (const [von, zu] of GEGENTEIL) {
    if (!von.test(zeile)) continue;
    const t = suche(zeile.replace(von, zu));
    if (t && t.wert !== null) return { stat: t.stat, wert: -t.wert };
  }
  return null;
}

/**
 * Zerlegt den kopierten Text. "basen" und "klassen" kommen aus dem Nachschlagewerk, "index" aus baueStatIndex.
 * Wirft einen Fehler mit verständlichem Text, wenn es kein Gegenstand ist.
 */
export function liesItem(text, { basen, klassen, index }) {
  const teile = String(text).replace(/\r/g, '').split(/^-{4,}\s*$/m).map((t) => t.split('\n').map((z) => z.trim()).filter(Boolean)).filter((t) => t.length);
  const felder = {};
  const feld = (zeile) => { const m = /^([^:{]{3,40}):(?:\s+(.*))?$/.exec(zeile); const id = m && FELDER[m[1].trim().toLowerCase()]; return id ? [id, m[2] ?? ''] : null; };
  const kopf = [];
  for (const z of teile[0] ?? []) { const f = feld(z); if (f) felder[f[0]] = f[1]; else kopf.push(z); }
  if (!felder.seltenheit) throw new Error(T('Das sieht nicht nach einem kopierten Gegenstand aus. Zeig im Spiel mit der Maus auf das Item und drück Strg+C.'));
  const seltenheit = SELTENHEIT[felder.seltenheit.toLowerCase()];
  if (!seltenheit) throw new Error(T('Dafür steht gerade kein Preis in der Liste. Was es kann, steht unter „Nachschlagen“.'));

  const klassenId = Object.entries(klassen).find(([, n]) => n.some((x) => x.toLowerCase() === felder.klasse?.toLowerCase()))?.[0] ?? null;
  const klein = (t) => t.toLowerCase();
  const hatNamen = kopf.length > 1;
  const typzeile = kopf.at(-1) ?? '';
  const inKlasse = klassenId ? basen.filter((b) => b.klasse === klassenId) : basen;
  // Magische Gegenstände tragen Vor- und Nachsilben im Namen; dort zählt der längste enthaltene Grundname.
  const enthaelt = (b) => [b.name, b.de].filter(Boolean).filter((n) => klein(typzeile) === klein(n) || klein(typzeile).includes(klein(n))).reduce((l, n) => Math.max(l, n.length), 0);
  const basis = inKlasse.map((b) => [b, enthaelt(b)]).filter(([, l]) => l).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;

  const eigenschaften = [];
  const unbekannt = [];
  let verdeckt = 0;
  let nachStufe = false;
  let verderbt = false;
  let nichtErkannt = false;
  for (const teil of teile.slice(1)) {
    const kopfzeilen = teil.map(feld);
    if (kopfzeilen.some(Boolean)) {
      kopfzeilen.forEach((f) => { if (!f) return; if (f[0] === 'ele' && felder.ele) felder.ele += `, ${f[1]}`; else felder[f[0]] ??= f[1]; });
      if (kopfzeilen.some((f) => f?.[0] === 'stufe')) nachStufe = true;
      continue;
    }
    if (/^(corrupted|verderbt|twice corrupted|doppelt verderbt)$/i.test(teil[0])) { verderbt = true; continue; }
    if (/^(unidentified|nicht identifiziert)/i.test(teil[0])) { nichtErkannt = true; continue; }
    if (!nachStufe) continue;
    let artAusKopf = null;
    const zeilen = [];
    for (const roh of teil) {
      if (roh.startsWith('{')) { artAusKopf = /implicit|impliziter/i.test(roh) ? 'implicit' : /enhancement|verstärkung/i.test(roh) ? 'enchant' : 'explicit'; continue; }
      if (/^\(.*\)$/.test(roh)) continue; // Erklärungen des Spiels
      if (VERDECKT.test(roh)) { verdeckt++; continue; }
      const m = /\s\((implicit|rune|added rune|enchant|crafted|fractured|desecrated)\)$/i.exec(roh);
      const ohneBereich = (m ? roh.slice(0, m.index) : roh).replace(/\s+—\s+.*$/, '').replace(/(\d)\([+-]?[\d.,]+[-–][+-]?[\d.,]+\)/g, '$1').replace(/\(\.\.\.\)$/, '').trim();
      zeilen.push({ text: ohneBereich, art: (m && HERKUNFT[m[1].toLowerCase()]) ?? artAusKopf ?? 'explicit', sicher: Boolean(m || artAusKopf) });
    }
    const gefunden = [];
    const offen = [];
    for (let i = 0; i < zeilen.length;) {
      let n = Math.min(4, zeilen.length - i);
      let t = null;
      for (; n > 0; n--) { t = findeStat(zeilen.slice(i, i + n).map((z) => z.text).join(' / '), zeilen[i].art, index); if (t) break; }
      if (t) { gefunden.push({ text: zeilen.slice(i, i + n).map((z) => z.text).join('\n'), art: zeilen[i].art, ...t }); i += n; } else { offen.push(zeilen[i]); i++; }
    }
    eigenschaften.push(...gefunden);
    // Ganze Abschnitte ohne Treffer sind meist Sprüche oder Hinweise; nur sicher erkennbare Eigenschaften melden.
    unbekannt.push(...offen.filter((z) => z.sicher || gefunden.length).map((z) => z.text));
  }

  const eins = (id) => (felder[id] ? zahlenIn(felder[id])[0] ?? null : null);
  const aps = eins('aps');
  const level = /(?:Level|Stufe)[^\d,]*(\d+)/i.exec(felder.bedarf ?? ''); // manche brauchen nur Attribute: „Requires: 113 Intelligence“
  const phys = felder.phys ? schaden(felder.phys) : 0;
  const ele = felder.ele ? schaden(felder.ele) : 0;
  const alles = phys + ele + (felder.chaos ? schaden(felder.chaos) : 0);
  const werte = { stufe: eins('stufe'), qualitaet: eins('qualitaet'), aps, crit: eins('crit'), ruestung: eins('ruestung'), ausweichen: eins('ausweichen'), schild: eins('schild'), runenschutz: eins('runenschutz'), block: eins('block'), spirit: eins('spirit'),
    fassungen: felder.fassungen ? (felder.fassungen.match(/\bS\b/g) ?? []).length || null : null,
    dps: aps && alles ? rund(alles * aps) : null, pdps: aps && phys ? rund(phys * aps) : null, edps: aps && ele ? rund(ele * aps) : null };
  return { name: hatNamen ? kopf[0] : null, typzeile, seltenheit, klasse: klassenId ?? basis?.klasse ?? null, basis, level: level ? Number(level[1]) : null, werte, verderbt, nichtErkannt, eigenschaften, unbekannt, verdeckt };
}

/** Währung, Runen, Gemmen und anderes mit festem Preis: { ware, anzahl }, sonst null. "waren" sind die Einträge der Preisliste. */
export function liesWare(text, waren) {
  const zeilen = String(text).split('\n').map((z) => z.trim());
  const kopf = zeilen.findIndex((z) => /^(Rarity|Seltenheit):/.test(z));
  const name = kopf < 0 ? '' : zeilen[kopf + 1]?.toLowerCase();
  const ware = name && waren.find((w) => [w.name, w.de].some((n) => n?.toLowerCase() === name));
  if (!ware) return null;
  const stapel = zeilen.map((z) => /^(?:Stack Size|Stapelgröße):\s*(\d[\d.,]*)/.exec(z)).find(Boolean);
  return { ware, anzahl: stapel ? liesWert(stapel[1]) : 1 };
}

/** Was wäre für diese Eigenschaft auf dem Grundgegenstand möglich? null, wenn es in den Spieldaten keine Angabe gibt. */
export function moeglich(stat, satz, gruppen, stufe = Infinity) {
  if (!satz) return null;
  let bester = null;
  for (const nr of satz) {
    const g = gruppen[nr];
    const reihe = g.stufen.map(([ab, en]) => { const b = wertebereich(en, stat.en); return b?.length ? { ab, b } : null; }).filter(Boolean);
    if (!reihe.length) continue;
    const jetzt = reihe.filter((x) => x.ab <= stufe);
    const grenze = (l) => (l.length ? Math.max(...l.map((x) => x.b[1])) : null);
    const e = { art: g.art, von: Math.min(...reihe.map((x) => x.b[0])), bis: grenze(jetzt), hoechstens: grenze(reihe), stufen: reihe.map((x) => ({ ab: x.ab, von: x.b[0], bis: x.b[1] })) };
    if (!bester || e.hoechstens > bester.hoechstens) bester = e;
  }
  return bester;
}

/** Note von 0 bis 100 innerhalb des möglichen Bereichs. */
export const guete = (wert, von, bis) => (bis === von ? 100 : Math.max(0, Math.min(100, Math.round(((wert - von) / (bis - von)) * 100))));

/** Suchmaske für ähnliche Angebote. "gewaehlt" sind Nummern der Eigenschaften, "anteil" z. B. 0.9 für mindestens 90 % des Werts. */
export function maskeZuItem(item, { gewaehlt, anteil = 0.9, gleicheBasis = false, unique = null, werte = [] }) {
  const m = leereMaske();
  if (unique) { m.seltenheit = 'unique'; m.gegenstand = { name: unique.name, typ: unique.basis, text: unique.de ?? unique.name }; } else {
    m.seltenheit = item.seltenheit;
    if (gleicheBasis && item.basis) m.gegenstand = { name: null, typ: item.basis.name, text: item.basis.de ?? item.basis.name };
    else m.art = artZuKlasse(item.klasse) ?? '';
  }
  // Bei negativen Werten (verringert) ist kleiner besser, deshalb wird dort die Obergrenze gesetzt.
  const grenze = (w) => (w === null ? { min: null, max: null } : w < 0 ? { min: null, max: Math.ceil(w * anteil) } : { min: Number.isInteger(w) && w >= 10 ? Math.floor(w * anteil) : rund(w * anteil), max: null });
  m.stats = item.eigenschaften.filter((_, i) => gewaehlt.includes(i)).slice(0, 20).map(({ stat: s, wert }) => ({ text: s.de ?? s.en, en: s.en, art: s.art, ids: s.ids, weitere: s.weitere, ...grenze(wert) }));
  if (m.stats.some((s) => s.weitere.length)) m.alleHerkunft = true;
  for (const id of werte) if (item.werte[id]) m.werte[id] = { min: (['aps', 'crit'].includes(id) ? rund : Math.floor)(item.werte[id] * anteil), max: null }; // bei 1,85 Angriffen zählt das Komma
  if (item.verderbt) m.verderbt = 'true';
  return m;
}

/** Vergleicht einen Gegenstand mit einer geplanten Suche: [{ text, wunsch, ist, gut }]. */
export function gegenPlan(item, maske) {
  return maske.stats.map((s) => {
    const e = item.eigenschaften.filter((x) => x.stat.en === s.en);
    const ist = e.length ? (e.some((x) => x.wert === null) ? null : rund(e.reduce((a, x) => a + x.wert, 0))) : undefined;
    const gut = ist !== undefined && (ist === null || ((s.min === null || ist >= s.min) && (s.max === null || ist <= s.max)));
    return { text: statText(s), min: s.min, max: s.max, ist, gut };
  });
}
