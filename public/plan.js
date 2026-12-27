// Charakter-Planer als reine Daten: Plätze, Prüfung, Kosten, Vorschläge. Wird auch vom Server und den Tests benutzt.
import { bewerte, tragbar, uniquesFuerKlasse } from './passend.js';
import { ARTEN, klassenZu, leereMaske, pruefeMaske } from './suche.js';
import { T } from './sprache.js';

const waffen = ARTEN.find(([, id]) => id === 'weapon')[2].map(([id]) => id);
const EINHAND = ['weapon.wand', 'weapon.sceptre', 'weapon.spear', 'weapon.onemace', 'weapon.onesword', 'weapon.oneaxe', 'weapon.dagger', 'weapon.trap', 'weapon.flail'];
/** [Kennung, Name, erlaubte Arten]; die erste Art ist die Vorgabe für die Suche. */
export const PLAETZE = [
  ['waffe', T('Waffe'), waffen], ['nebenhand', T('Nebenhand'), ['armour.shield', 'armour.towershield', 'armour.targe', 'armour.crestshield', 'armour.buckler', 'armour.focus', 'armour.quiver', ...EINHAND]],
  ['helm', T('Helm'), ['armour.helmet']], ['brust', T('Körperrüstung'), ['armour.chest']], ['handschuhe', T('Handschuhe'), ['armour.gloves']], ['stiefel', T('Stiefel'), ['armour.boots']],
  ['amulett', T('Amulett'), ['accessory.amulet']], ['ring1', T('Ring links'), ['accessory.ring']], ['ring2', T('Ring rechts'), ['accessory.ring']], ['guertel', T('Gürtel'), ['accessory.belt']],
  ['leben', T('Lebensfläschchen'), ['flask.life']], ['mana', T('Manafläschchen'), ['flask.mana']], ['phiole1', T('Phiole 1'), ['flask.charm']], ['phiole2', T('Phiole 2'), ['flask.charm']], ['phiole3', T('Phiole 3'), ['flask.charm']],
  ['juwel1', T('Juwel 1'), ['jewel']], ['juwel2', T('Juwel 2'), ['jewel']],
];
export const platzName = (id) => PLAETZE.find(([p]) => p === id)?.[1] ?? id;

export const leererCharakter = () => ({ id: '', name: T('Mein Charakter'), klasse: null, aufstieg: null, level: null, plaetze: {}, fertigkeiten: [], notiz: '', werte: null });

const text = (v, laenge, name) => { if (typeof v !== 'string' || v.length > laenge) throw new Error(T`Ungültige Angabe: ${name}`); return v; };
const oderNull = (v, laenge, name) => (v === null || v === undefined || v === '' ? null : text(v, laenge, name));

/** Werte, die Path of Building berechnet hat und die der Planer zeigt. */
export const ZAHLEN = ['Life', 'EnergyShield', 'Mana', 'Spirit', 'Ward', 'Armour', 'Evasion', 'FireResist', 'ColdResist', 'LightningResist', 'ChaosResist', 'TotalEHP'];
function pruefeWerte(w) {
  if (!w) return null;
  const z = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  return {
    stand: text(w.stand ?? '', 40, T('Stand')), eigen: Boolean(w.eigen), kennung: /^[0-9a-f]{40}$/.test(w.kennung ?? '') ? w.kennung : null, dps: z(w.dps),
    datei: oderNull(w.datei, 300, T('Datei')),
    anteile: (Array.isArray(w.anteile) ? w.anteile : []).slice(0, 5).map((a) => ({ name: text(a?.name, 200, T('Fertigkeit')), dps: z(a.dps) })),
    zahlen: Object.fromEntries(ZAHLEN.filter((n) => z(w.zahlen?.[n]) !== null).map((n) => [n, w.zahlen[n]])),
  };
}

/** Prüft einen Charakter und gibt eine saubere Kopie zurück. */
export const istLevel = (w) => w === null || (Number.isInteger(w) && w >= 1 && w <= 100);
export function pruefeCharakter(c) {
  const name = text(c?.name ?? '', 200, 'Name').trim();
  if (!name || name.length > 40) throw new Error(T('Bitte einen Namen mit höchstens 40 Zeichen eingeben.'));
  if (!/^[\w-]{1,60}$/.test(c.id ?? '')) throw new Error(T('Ungültiger Charakter'));
  const level = c.level ?? null;
  if (!istLevel(level)) throw new Error(T('Bitte ein Level von 1 bis 100 eingeben.'));
  const plaetze = {};
  for (const [id] of PLAETZE) {
    const p = c.plaetze?.[id];
    if (p) plaetze[id] = { maske: pruefeMaske(p.maske), da: Boolean(p.da), ...(p.teil ? { teil: { name: oderNull(p.teil.name, 120, T('Gegenstand')), basis: oderNull(p.teil.basis, 120, T('Gegenstand')) } } : {}) };
  }
  if (!Array.isArray(c.fertigkeiten) || c.fertigkeiten.length > 15) throw new Error(T('Höchstens 15 Fertigkeiten sind möglich.'));
  const fertigkeiten = c.fertigkeiten.map((f) => {
    if (!Array.isArray(f?.helfer) || f.helfer.length > 5) throw new Error(T('Höchstens 5 Unterstützungsgemmen je Fertigkeit sind möglich.'));
    return { id: text(f.id, 200, T('Fertigkeit')), helfer: f.helfer.map((x) => text(x, 200, T('Unterstützungsgemme'))) };
  });
  return { id: c.id, name, klasse: oderNull(c.klasse, 40, T('Klasse')), aufstieg: oderNull(c.aufstieg, 40, T('Aufstiegsklasse')), level, plaetze, fertigkeiten, notiz: text(c.notiz ?? '', 3000, T('Notiz')), werte: pruefeWerte(c.werte) };
}

/** Das Unique aus der Preisliste zu einem Platz; bei mehreren Fassungen die günstigste. */
export function uniqueZu(maske, uniques) {
  const g = maske.gegenstand;
  if (!g?.name) return null;
  return uniques.filter((u) => u.name === g.name && u.basis === g.typ && (maske.verderbt === '' || String(u.verderbt) === maske.verderbt)).sort((a, b) => a.preis - b.preis)[0] ?? null;
}

/** Kosten der noch fehlenden Uniques; "ohnePreis" zählt geplante Plätze, für die es keinen üblichen Preis gibt. */
export function kosten(c, uniques) {
  let summe = 0;
  let ohnePreis = 0;
  let offen = 0;
  for (const p of Object.values(c.plaetze)) {
    if (p.da) continue;
    offen++;
    const u = uniqueZu(p.maske, uniques);
    if (u) summe += u.preis; else ohnePreis++;
  }
  return { summe, ohnePreis, offen, da: Object.values(c.plaetze).filter((p) => p.da).length };
}

/** Wohin mit einem Gegenstand dieser Klasse? Der erste freie passende Platz, sonst der erste passende. */
export function platzFuer(klasse, plaetze) {
  const passend = PLAETZE.filter(([, , arten]) => arten.some((a) => klassenZu(a).includes(klasse))).map(([id]) => id);
  return passend.find((id) => !plaetze[id]) ?? passend[0] ?? null;
}

export const maskeFuerUnique = (u) => ({ ...leereMaske(), seltenheit: 'unique', gegenstand: { name: u.name, typ: u.basis, text: u.de ?? u.name }, verderbt: u.verderbt ? 'true' : '' });

const ZWEIHAND = ['Bow', 'Crossbow', 'Warstaff', 'Staff', 'Two Hand Mace', 'Two Hand Sword', 'Two Hand Axe', 'Talisman'];
/** Klasse des geplanten Gegenstands oder null, wenn sie nicht feststeht. */
function klasseVon(platz, uniques) {
  if (!platz) return null;
  const arten = platz.maske.art ? klassenZu(platz.maske.art) : [];
  return uniqueZu(platz.maske, uniques)?.klasse ?? (arten.length === 1 ? arten[0] : null);
}
/** Geht beides zusammen? Neben eine Zweihandwaffe passt nichts, nur zum Bogen gehört ein Köcher. */
const passtNeben = (waffe, neben) => !waffe || !neben || (neben === 'Quiver' ? waffe === 'Bow' : !ZWEIHAND.includes(waffe));

/** Was stimmt am Plan nicht? Liste kurzer Sätze. */
export function hinweise(c, klasse, uniques, fertigkeiten, name = (x) => x.de ?? x.name) {
  const l = [];
  for (const [id, titel] of PLAETZE) {
    const p = c.plaetze[id];
    const u = p && uniqueZu(p.maske, uniques);
    if (!u) continue;
    if (c.level && u.stufe > c.level) l.push(T`${titel}: „${name(u)}“ geht erst ab Level ${u.stufe}.`);
    if (klasse && !p.da && u.attribute?.length && !tragbar(u, klasse)) l.push(T`${titel}: „${name(u)}“ braucht Attribute, die deine Klasse von sich aus kaum hat.`);
  }
  if (c.plaetze.nebenhand && c.plaetze.waffe && !(c.plaetze.nebenhand.da && c.plaetze.waffe.da)) {
    const w = klasseVon(c.plaetze.waffe, uniques);
    const neben = klasseVon(c.plaetze.nebenhand, uniques);
    if (ZWEIHAND.includes(w) && !(w === 'Bow' && (neben === 'Quiver' || neben === null))) l.push(T('Deine Waffe ist zweihändig, prüf im Spiel, ob daneben noch Platz für die Nebenhand ist.'));
  }
  for (const f of c.fertigkeiten) {
    const d = fertigkeiten.find((x) => x.id === f.id);
    if (d?.level && c.level && d.level > c.level) l.push(T`Fertigkeit „${name(d)}“ geht erst ab Level ${d.level}.`);
  }
  return l;
}

/** Füllt leere Plätze mit tragbaren Uniques, die am besten zu den Schlagwörtern passen und zusammen im Budget bleiben. */
export function vorschlag(c, klasse, uniques, tags, budget) {
  const gruppen = uniquesFuerKlasse(uniques, klasse, c.level, []).flatMap((g) => g.treffer.map((t) => t.item));
  const neben = klasse.zubehoer.flatMap(klassenZu);
  const vergeben = new Set(Object.values(c.plaetze).map((p) => p.maske.gegenstand?.name).filter(Boolean));
  const leer = PLAETZE.filter(([id, , arten]) => !c.plaetze[id] && !arten[0].startsWith('flask') && (id !== 'nebenhand' || neben.length));
  let rest = budget;
  const ergebnis = {};
  leer.forEach(([id, , arten], n) => {
    const waffe = ergebnis.waffe?.item.klasse ?? klasseVon(c.plaetze.waffe, uniques);
    const erlaubt = id === 'nebenhand' ? neben.filter((k) => passtNeben(waffe, k)) : id === 'waffe' ? klasse.waffen.flatMap(klassenZu).filter((k) => passtNeben(k, klasseVon(c.plaetze.nebenhand, uniques))) : arten.flatMap(klassenZu);
    const anteil = rest / (leer.length - n); // was ein Platz übrig lässt, kommt den nächsten zugute
    const wahl = gruppen.filter((i) => erlaubt.includes(i.klasse) && !vergeben.has(i.name) && i.preis <= anteil && i.angebote >= 5)
      .map((item) => ({ item, ...bewerte(item, tags) })).filter((x) => !tags.length || x.punkte > 0).sort((a, b) => b.punkte - a.punkte || b.item.stufe - a.item.stufe || b.item.preis - a.item.preis)[0];
    if (!wahl) return;
    ergebnis[id] = wahl;
    vergeben.add(wahl.item.name);
    rest -= wahl.item.preis;
  });
  return ergebnis;
}
