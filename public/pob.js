// Liest Builds aus Path of Building (PoE2): Code auspacken, Klasse, Skills, Ausrüstung und die dort berechneten Werte. Reine Logik.
import { gegenPlan, liesItem, maskeZuItem } from './item.js';
import { PLAETZE, ZAHLEN } from './plan.js';
import { T } from './sprache.js';
import { leereMaske } from './suche.js';

const HOECHSTENS = 20_000_000; // Zeichen nach dem Auspacken, echte Builds haben unter 1 Million

/** Kennung eines Links auf pobb.in, der einzigen Teilen-Seite, die fremden Programmen den Abruf ausdrücklich erlaubt; sonst null. */
export const pobbinKennung = (text) => /^(?:https?:\/\/)?pobb\.in\/((?:u\/[\w-]{1,60}\/)?[\w-]{4,60})\/?(?:raw)?(?:[?#].*)?$/i.exec(text.trim())?.[1] ?? null;
/** Sieht das nach einem Build aus (Code oder Link von pobb.in)? Gepackte Daten beginnen immer mit „eN“ oder „eJ“. */
export const istBuild = (text) => pobbinKennung(text) !== null || /^e[JNFA][\w+/=-]{200,}\s*$/.test(text.trim());

export async function entpacke(code) {
  const kaputt = () => new Error(T('Das ist kein vollständiger Code aus Path of Building. Kopier ihn dort noch einmal mit „Copy“.'));
  const rein = code.replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/');
  let bytes;
  try { bytes = Uint8Array.from(atob(rein), (z) => z.charCodeAt(0)); } catch { throw kaputt(); }
  const strom = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'));
  const lesen = new TextDecoder();
  let text = '';
  try { for await (const teil of strom) { text += lesen.decode(teil, { stream: true }); if (text.length > HOECHSTENS) break; } } catch { throw kaputt(); }
  if (text.length > HOECHSTENS) throw new Error(T('Dieser Code ist zu groß.'));
  if (/<PathOfBuilding>/.test(text)) throw new Error(T('Dieser Build ist für Path of Exile 1. Hier passen nur Builds für Path of Exile 2.'));
  if (!/<PathOfBuilding2>/.test(text)) throw kaputt();
  return text;
}

const ZEICHEN = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const klar = (t) => t.replace(/&(?:(amp|lt|gt|quot|apos)|#(\d{1,7}));/g, (g, name, nr) => (name ? ZEICHEN[name] : Number(nr) <= 0x10ffff ? String.fromCodePoint(Number(nr)) : g));

/** Einfacher Leser für das XML von Path of Building: { name, attr, text, kinder }. */
export function liesXml(xml) {
  const wurzel = { name: '', attr: {}, text: '', kinder: [] };
  const stapel = [wurzel];
  const marke = /<\?[^>]*\?>|<!--[\s\S]*?-->|<(\/?)([\w:]+)((?:\s+[\w:]+="[^"]*")*)\s*(\/?)>/g;
  let ab = 0;
  for (const m of xml.matchAll(marke)) {
    const oben = stapel.at(-1);
    oben.text += klar(xml.slice(ab, m.index));
    ab = m.index + m[0].length;
    if (!m[2]) continue;
    if (m[1]) { if (stapel.length > 1) stapel.pop(); continue; }
    const e = { name: m[2], attr: Object.fromEntries([...m[3].matchAll(/([\w:]+)="([^"]*)"/g)].map((a) => [a[1], klar(a[2])])), text: '', kinder: [] };
    oben.kinder.push(e);
    if (!m[4]) stapel.push(e);
  }
  return wurzel;
}
const alle = (e, name) => e?.kinder.filter((k) => k.name === name) ?? [];
const eins = (e, name) => alle(e, name)[0];
/** Der gerade benutzte von mehreren Sätzen (Ausrüstung, Skills, Passivbaum). */
const aktiv = (liste, id) => liste.find((e) => e.attr.id === id) ?? liste[0];

/** Übersetzt den Item-Text von Path of Building in die Form, die das Spiel beim Kopieren liefert. */
export function alsSpieltext(roh) {
  const zeilen = roh.split('\n').map((z) => z.trim()).filter(Boolean);
  const seltenheit = /^Rarity: (\w+)/.exec(zeilen[0] ?? '')?.[1];
  if (!seltenheit) return null;
  const mitTitel = !['NORMAL', 'MAGIC'].includes(seltenheit);
  const name = zeilen.slice(1, mitTitel ? 3 : 2);
  const feld = (n) => zeilen.find((z) => z.startsWith(`${n}: `))?.slice(n.length + 2);
  const start = zeilen.findIndex((z) => /^Implicits: \d+$/.test(z));
  if (start < 0) return null;
  const vorne = Number(zeilen[start].slice(11));
  const fassung = [feld('Selected Variant'), ...zeilen.filter((z) => z.startsWith('Selected Alt Variant')).map((z) => z.split(': ')[1])].filter(Boolean);
  const vor = [];
  const hinten = [];
  const schluss = [];
  zeilen.slice(start + 1).forEach((z, i) => {
    if (/^(?:Twice )?Corrupted$/.test(z)) { schluss.push('Corrupted'); return; }
    if (/^(?:Mirrored|Sanctified)$/.test(z)) return;
    const marken = /^(?:\{[^}]*\})*/.exec(z)[0];
    const nur = /\{variant:([\d,]+)\}/.exec(marken)?.[1].split(',');
    if (marken.includes('{disabled}') || (nur && !nur.some((v) => fassung.includes(v)))) return;
    const anteil = Number(/\{range:([\d.]+)/.exec(marken)?.[1] ?? 0.5);
    const text = z.slice(marken.length).replace(/\((-?[\d.]+)-(-?[\d.]+)\)/g, (_, a, b) => {
      const stellen = 10 ** Math.max(...[a, b].map((x) => x.split('.')[1]?.length ?? 0));
      return String(Math.round((Number(a) + anteil * (Number(b) - Number(a))) * stellen) / stellen);
    }).replace(/\+-/g, '-');
    if (i < vorne) vor.push(`${text} (${marken.includes('{rune}') ? 'rune' : marken.includes('{enchant}') ? 'enchant' : 'implicit'})`);
    else hinten.push(text);
  });
  return [`Rarity: ${{ RELIC: 'Unique' }[seltenheit] ?? seltenheit}\n${name.join('\n')}`, `Item Level: ${feld('Item Level') ?? 1}`, vor.join('\n'), hinten.join('\n'), ...schluss].filter(Boolean).join('\n--------\n');
}

/** Dieselbe Eigenschaft steht manchmal zweimal da (z. B. gefertigt und gefunden); die Handelsseite zählt sie zusammen. */
function zusammen(item) {
  const nach = new Map();
  for (const e of item.eigenschaften.filter((x) => x.art === 'explicit')) {
    const k = e.stat.en;
    const alt = nach.get(k);
    if (alt && alt.wert !== null && e.wert !== null) alt.wert = Math.round((alt.wert + e.wert) * 100) / 100; else if (!alt) nach.set(k, { ...e });
  }
  return { ...item, eigenschaften: [...nach.values()], verderbt: false };
}

/** Die Suchmaske zu einem Teil: genau so wie getragen ("eigen") oder, zum Nachkaufen, 80 % der Werte und gut die Hälfte der Eigenschaften. */
export function maskeFuerTeil(teil, eigen, uniques) {
  const { item, name } = teil;
  if (item.seltenheit === 'unique') {
    const u = uniques.find((x) => x.name === name);
    const typ = u?.basis ?? item.basis?.name ?? item.typzeile;
    return { ...leereMaske(), seltenheit: 'unique', gegenstand: { name, typ, text: u?.de ?? name } };
  }
  const e = zusammen(item);
  if (!e.eigenschaften.length) return { ...leereMaske(), seltenheit: eigen ? item.seltenheit : '', gegenstand: item.basis ? { name: null, typ: item.basis.name, text: item.basis.de ?? item.basis.name } : null };
  const m = maskeZuItem(e, { gewaehlt: e.eigenschaften.map((_, i) => i), anteil: eigen ? 1 : 0.8 });
  // Halbe Stufen oder Aufladungen gibt es nicht: Aus „+3“ wird zum Nachkaufen „ab 2“, nicht „ab 2,4“.
  m.stats.forEach((s, i) => { if (Number.isInteger(e.eigenschaften[i].wert) && s.min !== null && s.min < 10) s.min = Math.max(1, Math.floor(s.min)); });
  if (!eigen && m.stats.length > 2) m.mindestens = Math.ceil(m.stats.length * 0.6);
  return m;
}

/** Suche nach etwas Besserem als dem getragenen Teil: gut die Hälfte der Eigenschaften mindestens so hoch wie jetzt. */
export const maskeFuerBesseres = (maske) => ({ ...structuredClone(maske), seltenheit: maske.seltenheit === 'magic' ? '' : maske.seltenheit, mindestens: maske.stats.length > 2 ? Math.ceil(maske.stats.length * 0.6) : null });

function liesWerte(build, hauptskill) {
  const zahlen = (name) => Object.fromEntries(alle(build, name).map((e) => [e.attr.stat, Number(e.attr.value)]).filter(([, w]) => Number.isFinite(w)));
  const s = zahlen('PlayerStat');
  const diener = zahlen('MinionStat');
  // „Full DPS“ zählt mehrere Skills zusammen, wenn das in Path of Building angehakt ist; sonst gilt der dort gewählte Hauptskill.
  const anteile = s.FullDPS > 0 ? alle(build, 'FullDPSSkill').map((e) => ({ name: e.attr.stat, dps: Number(e.attr.value) })).filter((x) => x.dps > 0).sort((a, b) => b.dps - a.dps).slice(0, 5) : [];
  const einzeln = [s.CombinedDPS, s.WithDotDPS, s.TotalDPS, s.TotalDotDPS, s.TotalDot, diener.CombinedDPS, diener.TotalDPS].find((x) => x > 0) ?? null;
  return { dps: s.FullDPS > 0 ? s.FullDPS : einzeln, anteile: anteile.length ? anteile : einzeln && hauptskill ? [{ name: hauptskill, dps: einzeln }] : [], zahlen: Object.fromEntries(ZAHLEN.filter((n) => n in s).map((n) => [n, s[n]])) };
}

const HAENDE = [['Weapon 1', 'Weapon 2'], ['Weapon 1 Swap', 'Weapon 2 Swap'], ['Weapon 1 Set 3', 'Weapon 2 Set 3']];
const FEST = { Helmet: 'helm', 'Body Armour': 'brust', Gloves: 'handschuhe', Boots: 'stiefel', Amulet: 'amulett', 'Ring 1': 'ring1', 'Ring 2': 'ring2', Belt: 'guertel', 'Charm 1': 'phiole1', 'Charm 2': 'phiole2', 'Charm 3': 'phiole3' };

/** Welches Item liegt wo? { teile: { platz: text }, zuviel: Anzahl ohne Platz im Planer, zweitwaffe } */
function liesAusruestung(wurzel) {
  const items = eins(wurzel, 'Items');
  const texte = new Map(alle(items, 'Item').map((e) => [e.attr.id, e.text]));
  const satz = aktiv(alle(items, 'ItemSet'), items?.attr.activeItemSet);
  const plaetze = new Map(alle(satz ?? items, 'Slot').filter((e) => texte.has(e.attr.itemId)).map((e) => [e.attr.name, texte.get(e.attr.itemId)]));
  const teile = {};
  const belegt = HAENDE.filter((h) => h.some((n) => plaetze.has(n)));
  const gewaehlt = HAENDE[Number(satz?.attr.weaponSet ?? 1) - 1];
  const haende = belegt.includes(gewaehlt) ? gewaehlt : belegt[0];
  if (haende) { teile.waffe = plaetze.get(haende[0]); teile.nebenhand = plaetze.get(haende[1]); }
  for (const [n, platz] of Object.entries(FEST)) teile[platz] = plaetze.get(n);
  const flaschen = ['Flask 1', 'Flask 2'].map((n) => plaetze.get(n)).filter(Boolean);
  teile.leben = flaschen.find((t) => /Life Flask/.test(t));
  teile.mana = flaschen.find((t) => /Mana Flask/.test(t));
  const baum = aktiv(alle(eins(wurzel, 'Tree'), 'Spec').map((e, i) => ({ ...e, attr: { ...e.attr, id: String(i + 1) } })), eins(wurzel, 'Tree')?.attr.activeSpec);
  const juwelen = alle(eins(baum, 'Sockets'), 'Socket').map((e) => texte.get(e.attr.itemId)).filter(Boolean);
  [teile.juwel1, teile.juwel2] = juwelen;
  return { teile: Object.fromEntries(Object.entries(teile).filter(([, t]) => t)), juwelen: Math.max(0, juwelen.length - 2), zweitwaffe: belegt.length > 1 };
}

function liesSkills(wurzel, build, { fertigkeiten, klassen, helfer }) {
  const skills = eins(wurzel, 'Skills');
  const satz = aktiv(alle(skills, 'SkillSet'), skills?.attr.activeSkillSet);
  const gruppen = alle(satz ?? skills, 'Skill');
  const bekannt = [...fertigkeiten, ...klassen.flatMap((k) => k.vonSelbst)];
  const nach = (liste) => { const id = new Map(liste.map((x) => [x.id, x.id])); const name = new Map(liste.map((x) => [x.name, x.id])); return (g) => id.get(g.gemId) ?? name.get(g.nameSpec) ?? null; };
  const alsSkill = nach(bekannt);
  const alsHelfer = nach(Object.entries(helfer).map(([id, x]) => ({ id, name: x.name })));
  const haupt = gruppen[Number(build.attr.mainSocketGroup ?? 1) - 1];
  const liste = [];
  const fremd = new Set();
  let hauptskill = null;
  for (const g of [haupt, ...gruppen.filter((x) => x !== haupt)]) {
    if (!g || g.attr.enabled === 'false' || g.attr.removed === 'true') continue;
    const gemmen = alle(g, 'Gem').filter((x) => x.attr.enabled !== 'false').map((x) => x.attr);
    const stuetzen = gemmen.map(alsHelfer).filter(Boolean);
    const aktive = gemmen.filter((x) => !alsHelfer(x));
    if (g === haupt) hauptskill = (aktive[Number(g.attr.mainActiveSkill) - 1] ?? aktive[0])?.nameSpec ?? null;
    const ids = aktive.map((x) => { const id = alsSkill(x); if (!id && x.nameSpec && !g.attr.source) fremd.add(x.nameSpec); return id; }).filter(Boolean);
    ids.forEach((id, i) => {
      const alt = liste.find((x) => x.id === id);
      const dazu = i === 0 ? stuetzen : [];
      if (alt) { if (!alt.helfer.length) alt.helfer = [...new Set(dazu)].slice(0, 5); } else liste.push({ id, helfer: [...new Set(dazu)].slice(0, 5) });
    });
  }
  return { fertigkeiten: liste.slice(0, 15), zuviel: Math.max(0, liste.length - 15), fremd: [...fremd], hauptskill };
}

/** Alles, was der Planer aus einem Build braucht. "daten" sind Klassen und Skills, "wissen" das Nachschlagewerk, "index" die Eigenschaften. */
export function liesBuild(xml, daten, wissen, index) {
  const wurzel = eins(liesXml(xml), 'PathOfBuilding2');
  const build = eins(wurzel, 'Build');
  if (!build) throw new Error(T('In diesem Code steht kein Charakter.'));
  const klasse = daten.klassen.find((k) => k.id === build.attr.className) ?? null;
  const level = Number(build.attr.level);
  const skills = liesSkills(wurzel, build, daten);
  const aus = liesAusruestung(wurzel);
  const teile = {};
  const unlesbar = [];
  for (const [platz, roh] of Object.entries(aus.teile)) {
    const text = alsSpieltext(roh);
    try {
      if (!text) throw new Error();
      const item = liesItem(text, { basen: wissen.basen, klassen: wissen.klassen, index });
      teile[platz] = { item, name: item.name ?? item.typzeile };
    } catch { unlesbar.push(platz); }
  }
  return {
    klasse: klasse?.id ?? null, aufstieg: klasse?.aufstieg.find((a) => [a.name, ...a.auch ?? []].includes(build.attr.ascendClassName))?.id ?? null, level: Number.isInteger(level) && level >= 1 && level <= 100 ? level : null,
    kennung: /^[0-9a-f]{40}$/.exec(eins(wurzel, 'Import')?.attr.lastCharacterHash ?? '')?.[0] ?? null,
    fertigkeiten: skills.fertigkeiten, teile, werte: liesWerte(build, skills.hauptskill),
    fehlt: { skills: skills.zuviel, fremd: skills.fremd, juwelen: aus.juwelen, zweitwaffe: aus.zweitwaffe, unlesbar },
  };
}

/** Path of Building beginnt immer mit einem leeren Build: Waldläuferin, Level 1. */
export const istLeererBuild = (b) => !b.fertigkeiten.length && !Object.keys(b.teile).length && !b.fehlt.fremd.length && !b.fehlt.unlesbar.length;

/** Hat das getragene Teil den Wunsch auf dem Einkaufszettel erfüllt? */
const erfuellt = (teil, maske) => (maske.gegenstand?.name ? maske.gegenstand.name === teil.name : maske.stats.length > 0 && gegenPlan(teil.item, maske).every((x) => x.gut));

/** Trägt den Build in einen Charakter ein. Ist es der eigene, gelten die Teile als vorhanden, und offene Wünsche bleiben auf dem Einkaufszettel. */
export function trageEin(charakter, build, { eigen, uniques, stand }) {
  const c = structuredClone(charakter);
  const plaetze = {};
  for (const [id] of PLAETZE) {
    const alt = c.plaetze[id];
    const teil = build.teile[id];
    if (eigen && alt && !alt.da && !(teil && erfuellt(teil, alt.maske))) plaetze[id] = alt;
    else if (teil) plaetze[id] = { maske: maskeFuerTeil(teil, eigen, uniques), da: eigen, teil: { name: eigen && teil.item.seltenheit === 'rare' ? teil.name : null, basis: teil.item.basis?.name ?? null } }; // „teil“ nur fürs Bild und den Namen
  }
  return { ...c, klasse: build.klasse ?? c.klasse, aufstieg: build.klasse ? build.aufstieg : c.aufstieg, level: build.level ?? c.level, plaetze, fertigkeiten: structuredClone(build.fertigkeiten), werte: { ...structuredClone(build.werte), stand, eigen, kennung: build.kennung, datei: build.datei ?? null } };
}

/** Der schon angelegte Charakter zu diesem Build: am liebsten derselbe wie beim letzten Mal, sonst ein eigener mit gleicher Klasse. */
export function bekannterCharakter(liste, build) {
  const eigene = liste.filter((c) => c.werte?.eigen);
  return eigene.find((c) => build.kennung && c.werte.kennung === build.kennung) ?? eigene.find((c) => c.klasse === build.klasse && !(c.werte.kennung && build.kennung)) ?? null;
}
