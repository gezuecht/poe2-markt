// Lootfilter zum Zusammenklicken: Beute fällt auf den Boden wie im Spiel, jede Einstellung wirkt sofort auf die Schilder.
import { holeKlassen, holeWissen } from './daten.js';
import { $, api, h, melde, mitTipp, speicher, toast } from './dom.js';
import { namen, passt, suchtext, uhrzeit, umgerechnet, zahl } from './format.js';
import { bild, geld, waehrungsbild, waehrungsname } from './karten.js';
import { AB, ARTEN, DATEINAME, FARBEN, GROESSEN, HAENDE, KLASSE, KOERPER, STILE, STRENGEN, TOENE, WAHL, WAHLSTILE, aussehen, baueRegeln, grenzen, leereEinstellungen, materialklassen, werte, wunschliste } from './lootregeln.js';
import { alleCharaktere } from './planer.js';
import { klassenZu } from './suche.js';
import { GEBIET, SPRACHE, T } from './sprache.js';

const GEBIETE = [[8, T('Erster Akt')], [40, T('Kampagne')], [68, T('Erste Karten')], [80, T('Hohe Karten')]];
const SCHUTZARTEN = [['str', T('Rüstung'), 'ruestung'], ['dex', T('Ausweichen'), 'ausweichen'], ['int', T('Energieschild'), 'schild']];
const BEFEHL = `/itemfilter ${DATEINAME.replace('.filter', '')}`;
const TAG = 24 * 3600_000;
const LICHT = { Red: '#ff5530', Purple: '#d26bff', Orange: '#ffa53a', Yellow: '#ffe36a', Green: '#6cff5e', Blue: '#5b9dff', Cyan: '#5ff2ff', Pink: '#ff8fd8', White: '#f4f1ea', Brown: '#b98452', Grey: '#a9a49a' };

let lage = null;
let wissen = null;
let klassen = null;
let grundlage = null; // NeverSinks Filter, auf dem unserer aufbaut
let materialklasse = new Map();
let sonderlinge = new Set(); // Grundgegenstände, die NeverSink eigens hervorhebt, taugen nicht als Beispiel für den Rest
let daten = null; // Antwort des Servers: Einstellungen, Stand der Datei im Spiel, Ordner
let e = null;
let regeln = [];
let beute = [];
let beuteLiga = null;
let gebiet = Number(speicher('lootgebiet')) || 40;
let gewaehlt = null;
let zeigeSchritte = false;
let kopiertOk = true;
let mehr = speicher('lootmehr') === '1'; // die einfache Ansicht ist Standard
let amBoden = speicher('lootansicht') === 'boden'; // sonst die Übersicht: jede Sorte in ihrem Fach
let faecher = new Map(); // wo jede Sorte zuletzt lag, damit Umgezogenes aufleuchtet
let ohne = false; // Boden ohne Filter zeigen, zum Vergleich
let waehltKlasse = false;
let schreibt = false;
let blinkt = null; // Art, die gerade umgestellt wurde: ihre Schilder leuchten kurz auf

const zufall = (l) => l[Math.floor(Math.random() * l.length)];
const zwischen = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const wuerfle = (l, n) => { const k = [...l]; const r = []; while (r.length < n && k.length) r.push(k.splice(Math.floor(Math.random() * k.length), 1)[0]); return r; };
const farbe = ([r, g, b, a = 255]) => `rgb(${r} ${g} ${b} / ${(a / 255).toFixed(2)})`;
const zeichneNeu = () => { if (lage?.istOffen('loot')) zeichne(); };

// ---------- Beute ----------
const ausBasis = (b, seltenheit, mehr = {}) => ({
  klasse: KLASSE[b.klasse] ?? wissen.klassen[b.klasse]?.[0], name: b.name, titel: namen(b)[0], bild: b.bild, seltenheit, gebiet, stufe: Math.min(gebiet + 1, 82), fund: seltenheit === 'Rare' && gebiet >= 65 ? zwischen(1, 5) : 0,
  ruestung: b.werte.ruestung, ausweichen: b.werte.ausweichen, energieschild: b.werte.schild, drop: b.level, schluessel: `${seltenheit}:${b.name}`, ...mehr,
});
const ausMaterial = (i) => ({ klasse: materialklasse.get(i.name) ?? (i.kategorie === 'UncutGems' ? 'Skill Gems' : 'Stackable Currency'), name: i.name, titel: namen(i)[0], bild: i.bild, gebiet, gemme: Number(/\(Level (\d+)\)$/.exec(i.name)?.[1]) || 0, preis: i.preis, stapel: 1, schluessel: `:${i.name}` });
const ausUnique = (i) => { const b = wissen.basen.find((x) => x.name === i.basis); return b ? ausBasis(b, 'Unique', { preis: i.preis, bild: i.bild, moeglich: [...new Set(lage.uniques.filter((u) => u.basis === i.basis).map((u) => namen(u)[0]))] }) : null; };
const wegstein = (n) => { const b = wissen.basen.find((x) => x.name === `Waystone (Tier ${n})`); return b ? { klasse: 'Waystones', name: b.name, titel: namen(b)[0], bild: b.bild, seltenheit: zufall(['Normal', 'Magic', 'Rare']), gebiet, wegstein: n, schluessel: `:${b.name}` } : null; };

/** Ein gemischter Haufen, wie er im gewählten Gebiet liegen könnte. Von allem etwas, damit jede Einstellung zu sehen ist. */
function wuerfleBeute() {
  const teile = wissen.basen.filter((b) => KLASSE[b.klasse] && !/^Rune(forged|mastered) /.test(b.name) && b.level <= gebiet && b.level >= Math.min(gebiet - 14, 55));
  const passend = teile.filter((b) => passtZuDir(b));
  const seltenheiten = ['Normal', 'Normal', 'Magic', 'Magic', 'Rare'];
  const material = lage.items.filter((i) => i.art === 'boerse');
  const spanne = (von, bis) => material.filter((i) => i.preis >= von && i.preis < bis && i.kategorie !== 'UncutGems');
  const gemmen = material.filter((i) => i.kategorie === 'UncutGems' && Math.abs(Number(/\(Level (\d+)\)/.exec(i.name)?.[1]) - gebiet / 4.2) <= 3);
  const flaschen = ['Lesser', 'Medium', 'Greater', 'Grand', 'Giant', 'Colossal', 'Gargantuan', 'Transcendent', 'Ultimate'];
  const flasche = flaschen[Math.min(flaschen.length - 1, Math.floor(gebiet / 7.5))];
  const karte = gebiet - 64;
  const eines = (...kategorien) => wuerfle(material.filter((i) => kategorien.includes(i.kategorie)), 1).map(ausMaterial);
  const grund = (klasse, name, seltenheit, aus = () => true) => wuerfle(wissen.basen.filter((b) => b.klasse === klasse && aus(b)), 1).map((b) => ausBasis(b, seltenheit, { klasse: name }));
  const l = [
    ...wuerfle(teile, 7).map((b) => ausBasis(b, zufall(seltenheiten))), ...wuerfle(passend, 3).map((b, i) => ausBasis(b, ['Rare', 'Magic', 'Normal'][i])),
    ...wuerfle(lage.uniques.filter((i) => !i.verderbt && i.stufe <= gebiet && KLASSE[i.klasse] && !/^Rune/.test(i.basis)), 2).map(ausUnique),
    ...wuerfle(spanne(0, 0.002), 3).map(ausMaterial), ...wuerfle(spanne(0.002, 0.1), 3).map(ausMaterial), ...wuerfle(spanne(0.1, 1), 1).map(ausMaterial), ...wuerfle(spanne(1, 60), 1).map(ausMaterial),
    ...wuerfle(gemmen, 2).map(ausMaterial), ...eines('Runes', 'SoulCores', 'Idols'), ...eines('Ritual'), ...grund('Jewel', 'Jewels', zufall(['Magic', 'Rare'])), ...grund('UtilityFlask', 'Charms', 'Magic', (b) => / Charm$/.test(b.name)), ...wissen.basen.filter((b) => b.name === `${flasche} Life Flask`).map((b) => ausBasis(b, 'Magic', { klasse: 'Life Flasks' })),
    ...(karte > 0 ? [wegstein(Math.min(16, karte)), wegstein(Math.max(1, karte - 9))] : []),
    { klasse: 'Gold', name: 'Gold', titel: T`${(gebiet * zwischen(3, 9)).toLocaleString(GEBIET)} Gold`, gebiet, stapel: gebiet * 5, schluessel: ':Gold', gold: true },
  ].filter(Boolean);
  beute = wuerfle(l, l.length).map((d, i) => ({ ...d, nr: i, x: zwischen(-9, 9), y: zwischen(-7, 7) }));
  beuteLiga = lage.liga;
  gewaehlt = null;
}
/** Von jeder Sorte Beute ein fester Vertreter. "sorte" heißt: Das Schild steht für eine ganze Gruppe, nicht für genau diesen Gegenstand. */
function sorten() {
  const material = lage.items.filter((i) => i.art === 'boerse');
  const ding = (name) => material.filter((i) => i.name === name).map(ausMaterial);
  const nachPreis = (kategorie) => material.filter((i) => i.kategorie === kategorie).sort((a, b) => a.preis - b.preis);
  const sorte = (titel, d) => (d ? [{ ...d, beispiel: d.titel, titel, sorte: true }] : []);
  const teile = wissen.basen.filter((b) => b.bild && KLASSE[b.klasse] && !/^Rune(forged|mastered) /.test(b.name) && b.level <= gebiet).sort((a, b) => b.level - a.level);
  /** Ein durchschnittliches Teil: nicht das beste, das dort fallen kann, denn das behandelt der Filter besser als den Rest. */
  const mitte = (l) => l[Math.floor(l.length / 2)];
  const teil = (passt, seltenheit, klassen, mehr) => { const b = klassen.map((k) => mitte(teile.filter((x) => x.klasse === k && passtZuDir(x) === passt && !sonderlinge.has(x.name) && x.level >= Math.min(gebiet - 14, 55)))).find(Boolean); return b && ausBasis(b, seltenheit, { fund: 0, ...mehr }); };
  const uniques = lage.uniques.filter((i) => !i.verderbt && i.bild && i.stufe <= gebiet && KLASSE[i.klasse] && !/^Rune/.test(i.basis) && wissen.basen.some((b) => b.name === i.basis)).sort((a, b) => a.preis - b.preis);
  const gemme = material.find((i) => /^Uncut Skill Gem/.test(i.name) && Number(/\(Level (\d+)\)/.exec(i.name)?.[1]) === Math.min(19, Math.max(1, Math.round(gebiet / 4.2))));
  const basis = (name, klasse, mehr) => wissen.basen.filter((b) => b.name === name).map((b) => ausBasis(b, 'Normal', { klasse, ...mehr }))[0];
  const flaschen = [['Lesser', 1], ['Medium', 4], ['Greater', 10], ['Grand', 16], ['Giant', 23], ['Colossal', 30], ['Gargantuan', 40], ['Transcendent', 50], ['Ultimate', 60]].filter(([, ab]) => ab <= gebiet).map(([n]) => `${n} Life Flask`);
  const phiole = wissen.basen.find((b) => b.klasse === 'UtilityFlask' && / Charm$/.test(b.name) && b.bild);
  const juwel = wissen.basen.find((b) => b.klasse === 'Jewel' && b.bild);
  const karten = gebiet >= 65;
  const HELD = ['Body Armour', 'Helmet', 'Gloves', 'Boots'];
  const FREMD = [...HELD, ...Object.keys(KLASSE)];
  const l = [
    { klasse: 'Gold', name: 'Gold', titel: 'Gold', gebiet, stapel: 200, schluessel: ':Gold', gold: true },
    ...ding('Divine Orb'), ...ding('Exalted Orb'), ...ding('Chaos Orb'), ...ding('Orb of Transmutation'),
    ...sorte(T('Ungeschnittene Gemme'), gemme && ausMaterial(gemme)),
    ...sorte(T('Teures Omen'), nachPreis('Ritual').slice(-1).map(ausMaterial)[0]), ...sorte(T('Billige Rune'), nachPreis('Runes').slice(0, 1).map(ausMaterial)[0]),
    ...sorte(T('Einzigartiges, wertvoll'), uniques.slice(-1).map(ausUnique)[0]), ...sorte(T('Einzigartiges, billig'), uniques.slice(0, 1).map(ausUnique)[0]),
    ...sorte(karten ? T('Seltenes für dich, gute Stufe') : T('Seltenes für dich'), teil(true, 'Rare', HELD, { fund: karten ? 4 : 0 })), ...(karten ? sorte(T('Seltenes für dich, niedrige Stufe'), teil(true, 'Rare', ['Gloves', ...HELD], { fund: 1 })) : []),
    ...sorte(T('Seltenes für andere'), teil(false, 'Rare', FREMD, { fund: karten ? 1 : 0 })),
    ...sorte(T('Magisches für dich'), teil(true, 'Magic', ['Helmet', ...HELD])), ...sorte(T('Magisches für andere'), teil(false, 'Magic', ['Helmet', ...FREMD])),
    ...sorte(T('Einfaches für dich'), teil(true, 'Normal', ['Boots', ...HELD])), ...sorte(T('Einfaches für andere'), teil(false, 'Normal', ['Boots', ...FREMD])),
    ...sorte(T('Seltenes Juwel'), juwel && ausBasis(juwel, 'Rare', { klasse: 'Jewels', fund: 0 })),
    ...sorte(T('Gutes Fläschchen'), basis(flaschen.at(-1), 'Life Flasks')), ...(flaschen.length > 2 ? sorte(T('Veraltetes Fläschchen'), basis(flaschen.at(-3), 'Life Flasks')) : []),
    ...sorte(T('Phiole'), phiole && ausBasis(phiole, 'Magic', { klasse: 'Charms' })),
    ...(karten ? [...sorte(T('Wegstein für dein Gebiet'), wegstein(Math.min(16, gebiet - 64))), ...(gebiet >= 75 ? sorte(T('Viel zu niedriger Wegstein'), wegstein(gebiet - 74)) : [])] : []),
  ];
  return l.map((d) => ({ ...d, nr: `s:${d.titel}` }));
}
function passtZuDir(b) {
  const k = KLASSE[b.klasse];
  if (KOERPER.includes(k)) return SCHUTZARTEN.every(([a, , wert]) => !e.schutz.length || e.schutz.includes(a) || !b.werte[wert]);
  return !HAENDE.includes(k) || !e.haende.length || e.haende.includes(k);
}

// ---------- Einstellungen ----------
const wuensche = () => wunschliste(alleCharaktere(), lage.merkliste, lage.liga, lage.items);
const baue = (strenge = e.strenge) => baueRegeln({ einstellungen: { ...e, strenge }, items: lage.items, grundlage, basen: wissen.basen, wuensche: wuensche() });
const rechne = () => { regeln = baue(); };
let merkUhr = 0;
function aendere(f) {
  f(e); rechne(); zeichneNeu();
  clearTimeout(merkUhr);
  merkUhr = setTimeout(async () => { try { await api('/api/lootfilter', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(e) }); } catch (x) { melde(x.message); } }, 400);
}
function nimmKlasse(k) {
  e.klasse = k.id; e.schutz = [...k.attribute];
  e.haende = [...k.waffen, ...k.zubehoer].flatMap(klassenZu).map((x) => KLASSE[x]).filter((x) => HAENDE.includes(x));
}
/** Niemand hat bisher gesagt, was zu ihm passt. Voreingestellt wird bewusst nichts. */
const offen = () => !e.klasse && !e.haende.length && !e.schutz.length;
const nimmAlle = (x) => { Object.assign(x, { klasse: 'alle', haende: [], schutz: [] }); };
const schalte = (l, x) => (l.includes(x) ? l.filter((y) => y !== x) : [...l, x]);

// ---------- Boden ----------
function schildStil(a) {
  if (!a) return '';
  const licht = a.strahl ? LICHT[a.strahl.split(' ')[0]] : null;
  return `--text:${farbe(a.text)};--rand:${farbe(a.rand)};--grund:${farbe(a.grund)};--groesse:${Math.round(a.groesse * 0.52)}px;${licht ? `--licht:${licht};` : ''}`;
}
const schildKlasse = (a) => `schild${a?.strahl ? (a.strahl.endsWith('Temp') ? ' strahl kurz' : ' strahl') : ''}${a ? '' : ' geist'}`;
const regelFuer = (d) => werte(regeln, d);
const zeig = (r) => aussehen(r, e);
/** So sehen Schilder ohne Filter aus: alle gleich groß, nur die Schriftfarbe zeigt die Seltenheit. */
const ohneFilter = (d) => ({ groesse: 32, text: FARBEN[d.seltenheit] ?? FARBEN.waehrung, rand: [0, 0, 0, 0], grund: [0, 0, 0, 200] });
const URTEIL = { jackpot: T('Unbedingt mitnehmen'), liste: T('Mitnehmen, danach suchst du'), wertvoll: T('Mitnehmen'), gut: T('Mitnehmen'), quest: T('Mitnehmen'), fuerdich: T('Ansehen, das passt zu dir'), normal: T('Kannst du mitnehmen'), klein: T('Kannst du liegen lassen'), weg: T('Siehst du im Spiel nicht') };

function schild(d, neu) {
  const r = regelFuer(d);
  const a = ohne ? ohneFilter(d) : r ? zeig(r) : null;
  const licht = `${schildStil(a)}--x:${d.x}px;--y:${d.y}px;--warte:${d.nr * 45}ms;${a ? '' : `--text:${farbe(FARBEN[d.seltenheit] ?? FARBEN.waehrung)};`}`;
  return mitTipp(h('button', { type: 'button', class: `${schildKlasse(a)}${neu ? ' faellt' : ''}${blinkt && r?.art === blinkt ? ' blinkt' : ''}${gewaehlt === d.nr ? ' an' : ''}`, style: licht, 'aria-label': a ? d.titel : T`${d.titel}, versteckt`, 'data-nr': String(d.nr), onclick: () => { gewaehlt = gewaehlt === d.nr ? null : d.nr; zeichneNeu(); } }, d.titel),
    () => [h('strong', {}, d.titel), d.moeglich ? h('div', { class: 'klein' }, T`Das könnte sein: ${d.moeglich.slice(0, 4).join(', ')}`) : null, d.preis ? h('p', {}, T('üblicher Preis'), ' ', geld(d.preis, lage, { stapel: !d.moeglich })) : null,
      h('p', {}, a ? r?.grund : T`Versteckt: ${r?.grund ?? ''}`), a?.ton ? h('div', { class: 'leise klein' }, T('Mit Ton, damit du es nicht übersiehst')) : null]);
}

const wechsler = (name, l, tu) => h('div', { class: 'gruppe', role: 'group', 'aria-label': name }, l.map(([id, text, an]) => h('button', { type: 'button', class: an ? 'an' : null, 'aria-pressed': String(an), onclick: () => tu(id) }, text)));
const gebietswahl = () => wechsler(T('Wo bist du unterwegs?'), (mehr ? GEBIETE : [GEBIETE[1], [80, T('Karten')]]).map(([lv, name]) => [lv, name, mehr ? lv === gebiet : (lv >= 65) === (gebiet >= 65)]), (lv) => { gebiet = lv; speicher('lootgebiet', String(lv)); wuerfleBeute(); zeichne(true); });
const ansichtswahl = () => wechsler(T('Ansicht'), [[false, T('Übersicht'), !amBoden], [true, T('Am Boden'), amBoden]], (x) => { amBoden = x; ohne = false; gewaehlt = null; speicher('lootansicht', x ? 'boden' : ''); zeichne(x); });

const FAECHER = [
  ['auf', T('Fällt sofort auf'), T('groß und farbig'), ['jackpot', 'liste', 'wertvoll', 'quest', 'gut', 'fuerdich']],
  ['normal', T('Normal zu sehen'), '', ['normal']],
  ['klein', T('Klein und blass'), T('kannst du liegen lassen'), ['klein']],
  ['weg', T('Versteckt'), T('siehst du im Spiel nicht'), ['weg']],
];
/** Jede Sorte Beute liegt in dem Fach, das der Filter ihr gibt. Stellt man etwas um, wandert sie sichtbar. */
function uebersicht() {
  const quelle = () => [T`Grundlage: der Filter von NeverSink, Fassung ${grundlage.version}`, ' ', h('a', { href: 'https://github.com/NeverSinkDev/NeverSink-Filter-for-PoE2', target: '_blank', rel: 'noopener noreferrer' }, T('ansehen ↗'))];
  const alle = sorten().map((d) => { const r = regelFuer(d); return { d, r, fach: FAECHER.find(([, , , stile]) => stile.includes(r?.stil ?? 'normal'))[0], rang: FAECHER[0][3].indexOf(r?.stil) }; });
  const vorher = faecher;
  faecher = new Map(alle.map(({ d, fach }) => [d.nr, fach]));
  const kachel = ({ d, r, fach }) => {
    const a = r ? zeig(r) : ohneFilter(d);
    const umgezogen = vorher.has(d.nr) && vorher.get(d.nr) !== fach;
    return h('button', { type: 'button', class: `sorte${umgezogen || (blinkt && r?.art === blinkt) ? ' umgezogen' : ''}${gewaehlt === d.nr ? ' an' : ''}`, 'data-nr': d.nr, onclick: () => { gewaehlt = gewaehlt === d.nr ? null : d.nr; zeichneNeu(); } },
      d.gold ? h('i', { class: 'kachelbild goldhaufen', 'aria-hidden': 'true' }) : bild(d.bild, '', 'kachelbild'),
      h('span', { class: schildKlasse(a).replace(/ strahl( kurz)?/, ''), style: a ? schildStil(a) : `--text:${farbe(FARBEN[d.seltenheit] ?? FARBEN.waehrung)};` }, d.titel));
  };
  return h('div', { class: 'boden faecher' },
    h('div', { class: 'beispiel' }, h('strong', {}, T('Das macht dein Filter')), h('span', { class: 'leise klein' }, T('Stell rechts etwas um, dann wandern die Sachen in ein anderes Fach.'), ' ', quelle())),
    h('div', { class: 'bodenkopf einfach' }, ansichtswahl(), gebietswahl()),
    FAECHER.map(([id, name, text]) => {
      const drin = alle.filter((x) => x.fach === id).sort((a, b) => a.rang - b.rang);
      return h('section', { class: `fach fach-${id}` }, h('h3', {}, name, text ? h('span', { class: 'leise klein' }, text) : null),
        drin.length ? h('div', { class: 'sorten' }, drin.map(kachel)) : h('p', { class: 'leise klein' }, id === 'weg' ? T('Nichts. Du siehst alles.') : T('Gerade nichts.')));
    }));
}

function boden(neu) {
  const sichtbar = beute.map((d) => [d, regelFuer(d)]).filter(([, r]) => r && r.stil !== 'weg');
  const punkte = sichtbar.flatMap(([d, r]) => { const k = zeig(r).karte; return k ? [h('i', { class: `punkt form-${k[2].toLowerCase()} gross-${k[0]}`, style: `left:${18 + ((d.nr * 37) % 66)}%;top:${20 + ((d.nr * 53) % 60)}%;background:${LICHT[k[1]]}` })] : []; });
  return h('div', { class: 'boden' },
    h('div', { class: 'beispiel' }, h('strong', {}, T('Beispielbild')), h('span', { class: 'leise klein' }, T('Ausgewürfelte Beute. So siehst du, was deine Einstellungen im Spiel ändern.'))),
    h('div', { class: `bodenkopf${mehr ? '' : ' einfach'}` },
      ansichtswahl(), wechsler(T('Vergleich'), [[true, T('Ohne Filter'), ohne], [false, T('Mit Filter'), !ohne]], (x) => { ohne = x; zeichne(); }),
      gebietswahl(),
      h('button', { type: 'button', class: 'drehen', onclick: () => { wuerfleBeute(); zeichne(true); } }, T('Andere Beispiele')),
      mehr && !ohne ? h('span', { class: 'leise klein' }, T`${beute.length - sichtbar.length} von ${beute.length} versteckt`) : null),
    mehr && !ohne && e.karte ? h('div', { class: 'minikarte', 'aria-hidden': 'true' }, punkte) : null,
    h('div', { class: 'haufen' }, beute.map((d) => schild(d, neu))));
}

/** Leiste unter dem Boden: Was ist das, warum sieht es so aus, wie soll es aussehen? */
function wahlleiste() {
  const d = (amBoden ? beute : sorten()).find((x) => x.nr === gewaehlt);
  if (!d) return h('div', { class: 'lootwahl leise' }, !amBoden ? T('Klick auf ein Bild, dann steht hier, warum es in diesem Fach liegt.') : mehr ? T('Klick auf ein Schild und bestimm selbst, wie es im Spiel aussieht. Was hier durchsichtig ist, siehst du im Spiel nicht.') : T('Klick auf ein Schild, dann steht hier, ob sich das Aufheben lohnt.'));
  const r = regelFuer(d);
  const eigene = e.eigene[d.schluessel];
  const zusatz = { Unique: T('Einzigartig'), Rare: T('Selten'), Magic: T('Magisch'), Normal: 'Normal' }[d.schluessel.split(':')[0]];
  return h('div', { class: 'lootwahl' }, d.gold ? h('i', { class: 'kachelbild goldhaufen', 'aria-hidden': 'true' }) : bild(d.bild, d.titel, 'platzbild'),
    h('div', { class: 'lootname' }, h('strong', { style: `color:${farbe(FARBEN[d.seltenheit] ?? FARBEN.waehrung)}` }, d.titel), h('span', { class: 'leise klein' }, [d.sorte ? T`zum Beispiel ${d.beispiel}` : zusatz, r?.grund].filter(Boolean).join(' · ')), d.preis ? h('span', { class: 'klein' }, geld(d.preis, lage, { stapel: !d.moeglich })) : null),
    !mehr || d.sorte || d.gold ? h('div', { class: 'urteil' }, h('strong', {}, d.gold ? T('Immer mitnehmen') : URTEIL[r?.stil ?? 'normal']), d.gold ? null : mehr ? h('span', { class: 'klein leise' }, T('Umstellen kannst du das rechts mit den Bildern.')) : h('button', { type: 'button', class: 'leiser klein', onclick: () => zeigeMehr(true) }, T('Selbst bestimmen'))) :
    h('div', { class: 'stilwahl', role: 'group', 'aria-label': T('Aussehen im Spiel') }, WAHLSTILE.map((s) => { const a = zeig({ stil: s, farbe: d.seltenheit ?? 'waehrung' });
      return h('button', { type: 'button', class: `${schildKlasse(a)}${(r?.stil ?? 'normal') === s ? ' an' : ''}`, style: schildStil(a), 'aria-pressed': String(r?.stil === s), onclick: () => aendere((x) => { x.eigene[d.schluessel] = s; }) }, STILE[s].name); }),
    eigene ? h('button', { type: 'button', class: 'leiser klein', onclick: () => aendere((x) => { delete x.eigene[d.schluessel]; }) }, T('Wieder automatisch')) : null));
}

function legende() {
  const zeile = (stil, text, farbe = 'waehrung') => { const a = zeig({ stil, farbe }); return h('div', {}, h('span', { class: schildKlasse(a).replace(' strahl', ''), style: schildStil(a) }, STILE[stil].name), h('span', { class: 'klein leise' }, text)); };
  const REST = T('Alles andere sieht aus wie im Filter von NeverSink: je größer und bunter, desto besser.');
  if (!mehr) return h('div', { class: 'legende einfach' }, h('h3', {}, T('Was heißt das am Boden?')), h('div', {}, zeile('jackpot', URTEIL.jackpot), zeile('wertvoll', URTEIL.wertvoll), zeile('fuerdich', URTEIL.fuerdich, 'Rare'), zeile('klein', URTEIL.klein)), h('p', { class: 'klein leise' }, REST));
  const ab = (stil) => [T('ab '), geld(grenzen(e.ab).find(([s]) => s === stil)[1], lage)];
  return h('div', { class: 'legende' }, h('h3', {}, T('So liest du die Schilder')),
    h('div', {}, zeile('jackpot', ab('jackpot')), zeile('wertvoll', ab('wertvoll')), zeile('fuerdich', T('seltene Ausrüstung, die zu deiner Klasse passt'), 'Rare'), zeile('liste', T('fehlt dir noch im Planer oder steht auf der Merkliste'), 'Unique')),
    h('p', { class: 'klein leise' }, REST, ' ', T('Die Preise kommen aus deiner Liga und werden bei jedem Übernehmen neu eingerechnet.')));
}

// ---------- Regler rechts ----------
const zeigeMehr = (an) => { mehr = an; speicher('lootmehr', an ? '1' : ''); zeichne(); };
const nummer = (n) => h('span', { class: 'nr', 'aria-hidden': 'true' }, String(n));

/** Einfache Ansicht: nur die Klasse, ohne einzelne Waffen- und Rüstungsarten. */
function klassenwahl() {
  const k = klassen.klassen.find((x) => x.id === e.klasse);
  const nimm = (tu) => { waehltKlasse = false; aendere(tu); };
  return h('section', { class: 'lootteil' }, h('h2', {}, nummer(1), T('Für welche Klasse?')),
    waehltKlasse || offen() ? h('div', { class: 'reiter unter' }, klassen.klassen.map((x) => h('button', { type: 'button', class: x === k ? 'an' : null, 'aria-pressed': String(x === k), onclick: () => nimm(() => nimmKlasse(x)) }, namen(x)[0])),
      h('button', { type: 'button', class: e.klasse === 'alle' ? 'an' : null, 'aria-pressed': String(e.klasse === 'alle'), onclick: () => nimm(nimmAlle) }, T('Alle Klassen')))
      : h('div', { class: 'gewaehlt' }, h('strong', {}, k ? namen(k)[0] : e.haende.length || e.schutz.length ? T('Eigene Auswahl') : T('Alle Klassen')), h('button', { type: 'button', class: 'drehen', onclick: () => { waehltKlasse = true; zeichne(); } }, T('Ändern'))));
}
function strengeWahl() {
  const alle = sorten();
  const zahl = (id) => { const r = baue(id); return alle.filter((d) => werte(r, d)?.stil === 'weg').length; };
  return h('section', { class: 'lootteil' }, h('h2', {}, mehr ? null : nummer(2), T('Wie viel willst du sehen?')), h('div', { class: 'strengen' }, STRENGEN.map(([id, name, text], nr) => { const n = zahl(id);
    return h('button', { type: 'button', class: `strenge${id === e.strenge ? ' an' : ''}`, 'aria-pressed': String(id === e.strenge), onclick: () => aendere((x) => { x.strenge = id; }) },
      h('span', { class: 'stapel', 'aria-hidden': 'true' }, Array.from({ length: 7 }, (_, i) => h('i', { class: i < 7 - nr * 2 ? `s${i}` : 'aus' }))), h('span', {}, h('strong', {}, name), h('span', { class: 'klein leise' }, text), h('span', { class: 'klein' }, n ? T`versteckt ${n} von ${alle.length} Sorten` : T('versteckt nichts')))); })));
}

function klassenteil() {
  const kachel = (an, url, name, tu) => h('button', { type: 'button', class: `lootkachel${an ? ' an' : ''}`, 'aria-pressed': String(an), title: name, onclick: tu }, bild(url, name, 'kachelbild'), h('span', {}, name.replace(/hand(?=\p{L}{5})/u, 'hand\u00ad')));
  const muster = (pruefe) => wissen.basen.filter((b) => b.bild && pruefe(b)).at(-1)?.bild;
  const haende = Object.entries(KLASSE).filter(([, k]) => HAENDE.includes(k));
  const alles = e.klasse === 'alle' && !e.haende.length && !e.schutz.length;
  return h('section', { class: 'lootteil' }, h('h2', {}, T('Was trägst du?')), h('p', { class: 'klein leise' }, T('Was zu dir passt, wird grün hervorgehoben. Der Rest wird je nach Strenge kleiner oder verschwindet.')),
    h('div', { class: 'reiter unter' }, klassen.klassen.map((k) => h('button', { type: 'button', class: k.id === e.klasse ? 'an' : null, 'aria-pressed': String(k.id === e.klasse), onclick: () => aendere(() => nimmKlasse(k)) }, namen(k)[0])),
      h('button', { type: 'button', class: alles ? 'an' : null, 'aria-pressed': String(alles), onclick: () => aendere(nimmAlle) }, T('Alles passt'))),
    h('h3', {}, T('In den Händen')), h('div', { class: 'lootkacheln' }, haende.map(([id, k]) => kachel(e.haende.includes(k), muster((b) => b.klasse === id && !/^Rune/.test(b.name)), wissen.klassen[id]?.[SPRACHE === 'en' ? 0 : 1] ?? k, () => aendere((x) => { x.haende = schalte(x.haende, k); })))),
    h('h3', {}, T('Am Körper')), h('div', { class: 'lootkacheln breit' }, SCHUTZARTEN.map(([a, name, wert]) => kachel(e.schutz.includes(a), muster((b) => b.klasse === 'Body Armour' && !/^Rune/.test(b.name) && b.werte[wert] && SCHUTZARTEN.every(([, , w]) => w === wert || !b.werte[w])), name, () => aendere((x) => { x.schutz = schalte(x.schutz, a); })))));
}

/** Eine Kachel je Art von Beute. Ein Klick schaltet weiter, die passenden Schilder links leuchten kurz auf. */
function artenteil() {
  const material = (pruefe) => lage.items.find((i) => i.art === 'boerse' && i.bild && pruefe(i))?.bild;
  const basis = (pruefe) => wissen.basen.find((b) => b.bild && pruefe(b))?.bild;
  const BILD = {
    waehrung: material((i) => i.name === 'Divine Orb'), gemme: material((i) => /^Uncut Skill Gem/.test(i.name)), rune: material((i) => i.kategorie === 'Runes'), omen: material((i) => i.kategorie === 'Ritual'),
    unique: lage.uniques.filter((i) => i.bild && i.klasse === 'Amulet').sort((a, b) => b.preis - a.preis)[0]?.bild, juwel: basis((b) => b.klasse === 'Jewel'), wegstein: basis((b) => b.name === 'Waystone (Tier 15)'), phiole: basis((b) => b.name === 'Ultimate Life Flask'),
    selten: basis((b) => b.klasse === 'Body Armour' && b.level >= 60), magisch: basis((b) => b.klasse === 'Helmet' && b.level >= 40), einfach: basis((b) => b.klasse === 'Boots'),
  };
  return h('section', { class: 'lootteil' }, h('h2', {}, T('Was willst du am Boden sehen?')), h('p', { class: 'klein leise' }, T('Klick auf ein Bild schaltet es um. „Automatisch“ richtet sich nach deiner Wahl oben.')),
    h('div', { class: 'lootkacheln arten' }, ARTEN.map(([id, name, moeglich]) => {
      const jetzt = e.arten[id] ?? 'auto';
      const danach = ['auto', ...moeglich, 'auto'][['auto', ...moeglich].indexOf(jetzt) + 1];
      return h('button', { type: 'button', class: `lootkachel wahl-${jetzt}`, 'aria-label': `${name}: ${WAHL[jetzt]}`, onclick: () => { blinkt = id; aendere((x) => { delete x.arten[id]; if (danach !== 'auto') x.arten[id] = danach; }); blinkt = null; } },
        bild(BILD[id], name, 'kachelbild'), h('span', {}, name), h('strong', {}, WAHL[jetzt]));
    })),
    Object.keys(e.arten).length ? h('button', { type: 'button', class: 'leiser klein', onclick: () => aendere((x) => { x.arten = {}; }) }, T('Alles auf „Automatisch“')) : null);
}

/** Aussehen und Töne: je Zeile eine Entscheidung. */
function aussehenteil() {
  const zeile = (name, feld, l) => h('div', { class: 'regelzeile' }, h('span', {}, name), h('div', { class: 'gruppe', role: 'group', 'aria-label': name }, l.map(([wert, text]) => h('button', { type: 'button', class: e[feld] === wert ? 'an' : null, 'aria-pressed': String(e[feld] === wert), onclick: () => aendere((x) => { x[feld] = wert; }) }, text))));
  const anAus = [[true, T('An')], [false, T('Aus')]];
  const muenze = lage.kurse.exalted ? 'exalted' : 'divine';
  const preis = (wert) => { const n = umgerechnet(wert, muenze, lage.kurse).wert; return `${zahl(n > 10 ? Math.round(n) : n)} `; };
  return h('section', { class: 'lootteil' }, h('h2', {}, T('Aussehen und Töne')),
    zeile(T('Größe der Schilder'), 'groesse', GROESSEN), zeile(T('Lichtstrahl bei guten Funden'), 'strahlen', anAus), zeile(T('Zeichen auf der Minikarte'), 'karte', anAus), zeile(T('Ton bei guten Funden'), 'ton', TOENE),
    zeile(T('Wertvoll ist etwas ab'), 'ab', Object.entries(AB).map(([id, wert]) => [id, h('span', { class: 'geld' }, preis(wert), waehrungsbild(muenze, lage))])),
    h('p', { class: 'klein leise' }, h('span', { class: 'geld' }, waehrungsbild(muenze, lage), ` = ${waehrungsname(muenze, lage)}. `), T('Die Töne kannst du erst im Spiel hören.')));
}

/** Ein Gegenstand nach Namen: fällt auf den Boden und ist gleich ausgewählt. */
function lasseFallen(d) {
  amBoden = true;
  const da = beute.find((x) => x.schluessel === d.schluessel);
  if (da) gewaehlt = da.nr;
  else { const nr = Math.max(-1, ...beute.map((x) => x.nr)) + 1; beute = [...beute, { ...d, nr, x: 0, y: 0 }]; gewaehlt = nr; }
  zeichneNeu();
  document.querySelector(`.schild[data-nr="${gewaehlt}"]`)?.scrollIntoView({ block: 'center' });
}
function findeDing(schluessel) {
  const [, seltenheit, name] = /^(\w*):(.*)$/.exec(schluessel);
  const i = !seltenheit && lage.items.find((x) => x.art === 'boerse' && x.name === name);
  if (i) return ausMaterial(i);
  const stein = /^Waystone \(Tier (\d+)\)$/.exec(name);
  if (stein) return wegstein(Number(stein[1]));
  const b = wissen.basen.find((x) => x.name === name);
  if (!b) return { klasse: '', name, titel: name, gebiet, schluessel };
  const u = seltenheit === 'Unique' && lage.uniques.find((x) => x.basis === name);
  return (u && ausUnique(u)) || ausBasis(b, seltenheit || 'Normal', { schluessel });
}

function eigeneTeil() {
  const eintraege = Object.entries(e.eigene);
  const vorschlaege = h('div', { class: 'vorschlaege', hidden: true });
  const material = lage.items.filter((i) => i.art === 'boerse');
  const suche = h('input', { type: 'text', autocomplete: 'off', placeholder: T('Gegenstand suchen, z. B. Chaossphäre'), 'aria-label': T('Gegenstand für eine eigene Regel suchen'), oninput: () => {
    const treffer = suche.value.trim() ? [...material.filter((i) => passt(i.such, suche.value)).slice(0, 6).map((i) => ausMaterial(i)), ...wissen.basen.filter((b) => KLASSE[b.klasse] && !/^Rune(forged|mastered) /.test(b.name) && passt(b.such ??= suchtext(b), suche.value)).slice(0, 4).map((b) => ausBasis(b, 'Rare'))] : [];
    vorschlaege.replaceChildren(...(treffer.length ? treffer.map((d) => h('button', { type: 'button', onpointerdown: (x) => x.preventDefault(), onclick: () => lasseFallen(d) }, bild(d.bild, d.titel), h('span', {}, d.titel, d.seltenheit ? h('span', { class: 'leise klein' }, ` · ${T('Selten')}`) : null))) : [h('p', { class: 'leise' }, T('Nichts gefunden'))]));
    vorschlaege.hidden = !suche.value.trim();
  }, onblur: () => { setTimeout(() => { vorschlaege.hidden = true; }, 150); } });
  return h('section', { class: 'lootteil' }, h('h2', {}, T('Deine eigenen Regeln')), h('div', { class: 'statsuche' }, suche, vorschlaege),
    eintraege.length ? h('div', { class: 'eigene' }, eintraege.map(([k, stil]) => { const d = findeDing(k); const a = zeig({ stil, farbe: k.split(':')[0] || 'waehrung' });
      return h('span', {}, h('button', { type: 'button', class: schildKlasse(a).replace(' strahl', ''), style: `${schildStil(a)}${a ? '' : `--text:${farbe(FARBEN.Normal)};`}`, title: STILE[stil].name, onclick: () => lasseFallen(d) }, d.titel),
        h('button', { type: 'button', class: 'zu', title: T('Regel löschen'), 'aria-label': T`Regel für ${d.titel} löschen`, onclick: () => aendere((x) => { delete x.eigene[k]; }) }, '✕')); }))
      : h('p', { class: 'klein leise' }, T('Noch keine. Klick links auf ein Schild oder such hier nach einem Gegenstand.')));
}

// ---------- Ins Spiel ----------
/** Nur was den Filter wirklich ändert; die Reihenfolge des Anklickens zählt nicht. */
const kern = (x) => {
  const y = { ...leereEinstellungen(), ...x };
  return JSON.stringify([y.strenge, y.ton, y.ab, y.groesse, y.strahlen, y.karte, [...y.haende].sort(), [...y.schutz].sort(), Object.entries(y.arten).sort(), Object.entries(y.eigene).sort()]);
};
const liste = (l) => JSON.stringify((l ?? []).map((w) => `${w.unique}:${w.name}`).sort());

function zustand() {
  const s = daten.stand;
  if (!daten.ordner) return [T('Der Spielordner fehlt noch. Starte Path of Exile 2 einmal und komm dann wieder.'), 'warnung'];
  if (offen()) return [T('Wähl zuerst oben deine Klasse.'), 'warnung'];
  if (!s) return [T('Noch nicht im Spiel.'), 'leise'];
  if (kern(s.einstellungen) !== kern(e)) return [T('Du hast etwas geändert, im Spiel gilt noch der alte Stand.'), 'warnung'];
  if (s.liga !== lage.liga) return [T`Im Spiel gelten noch die Preise der Liga ${s.liga}.`, 'warnung'];
  if (s.grundlage !== grundlage.version) return [T('Den Filter gibt es jetzt in einer neueren Fassung. Einmal übernehmen, dann gilt sie auch im Spiel.'), 'warnung'];
  if (liste(s.wuensche) !== liste(wuensche())) return [T('Dein Einkaufszettel oder deine Merkliste hat sich geändert. Einmal übernehmen, dann weiß es auch das Spiel.'), 'warnung'];
  if (Date.now() - s.zeit > TAG) return [T('Die Preise im Filter sind älter als einen Tag. Einmal übernehmen frischt sie auf.'), 'warnung'];
  return [T`Liegt im Spielordner, Stand ${new Date(s.zeit).toLocaleDateString(GEBIET, { day: 'numeric', month: 'long' })}, ${uhrzeit(s.zeit)} Uhr.`, 'ok'];
}
const kopiere = async () => { try { await navigator.clipboard.writeText(BEFEHL); return true; } catch { return false; } };

async function uebernimm() {
  if (schreibt) return;
  const kopiert = kopiere(); // gleich beim Klick, später erlaubt es der Browser nicht mehr sicher
  schreibt = true; clearTimeout(merkUhr); zeichneNeu();
  try {
    daten = await api('/api/lootfilter', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ liga: lage.liga, einstellungen: e }) });
    kopiertOk = await kopiert; zeigeSchritte = true; ohne = false; melde();
  } catch (x) { melde(x.message); }
  schreibt = false; zeichneNeu();
}

/** Nach dem Übernehmen steht rechts nur noch, was im Spiel zu tun ist. */
function schritte() {
  const taste = (...l) => h('span', { class: 'tasten' }, l.flatMap((x, i) => [i ? ' + ' : null, h('kbd', {}, x)]));
  const pfeil = () => h('span', { class: 'leise', 'aria-hidden': 'true' }, '→');
  return h('div', { class: 'lootschritte' }, h('h2', {}, T('Gespeichert. Jetzt im Spiel einschalten:')),
    h('ol', {}, h('li', {}, nummer(1), h('div', {}, T('Geh mit deinem Charakter ins Spiel.'))),
      h('li', {}, nummer(2), h('div', {}, T('Drück auf der Tastatur nacheinander:'), h('div', { class: 'tastenfolge' }, taste('Enter'), pfeil(), kopiertOk ? taste(T('Strg'), 'V') : h('code', {}, BEFEHL), pfeil(), taste('Enter')))),
      h('li', {}, nummer(3), h('div', {}, T('Fertig. Die Schilder am Boden sehen jetzt aus wie hier.')))),
    h('button', { type: 'button', class: 'haupt', onclick: () => { zeigeSchritte = false; zeichne(); } }, T('Hab ich gemacht')),
    h('details', {}, h('summary', {}, T('Es passiert nichts?')), h('p', {}, T('Such in den Optionen des Spiels den Gegenstandsfilter und wähl dort „PoE2-Markt“ aus. Steht er schon da, lad ihn einmal neu.')),
      h('p', {}, T('Der Befehl für den Chat heißt:'), ' ', h('code', {}, BEFEHL), ' ', h('button', { type: 'button', class: 'leiser klein', onclick: async () => { toast((await kopiere()) ? T('Kopiert.') : T`Kopieren ging nicht. Tipp ihn ab: ${BEFEHL}`); } }, T('nochmal kopieren')))),
    h('p', { class: 'klein leise' }, T('Das machst du jedes Mal, wenn du hier etwas geändert und übernommen hast.')));
}

function zeichne(neu = false) {
  const inhalt = $('inhalt');
  const scroll = [inhalt.scrollTop, document.querySelector('.lootregler')?.scrollTop ?? 0];
  const [text, art] = zustand();
  const regler = zeigeSchritte ? [schritte()] : [
    ...(mehr ? [strengeWahl(), artenteil(), klassenteil(), aussehenteil(), eigeneTeil()] : [klassenwahl(), strengeWahl()]),
    h('button', { type: 'button', class: 'drehen lootmehr', onclick: () => zeigeMehr(!mehr) }, mehr ? T('Einfache Ansicht') : [h('strong', {}, T('Mehr einstellen')), h('span', { class: 'klein leise' }, T('Gemmen, Währung, Juwelen, Waffen, Größe, Töne, eigene Regeln'))]),
    h('div', { class: 'lootleiste' }, h('div', {}, mehr ? null : nummer(3), h('button', { type: 'button', class: 'haupt', disabled: !daten.ordner || schreibt || offen(), onclick: uebernimm }, schreibt ? T('Wird gespeichert …') : T('Ins Spiel übernehmen')), h('span', { class: `klein ${art}` }, text,
      daten.stand ? [' ', h('button', { type: 'button', class: 'leiser klein', onclick: async () => { kopiertOk = await kopiere(); zeigeSchritte = true; zeichne(); } }, T('Anleitung zeigen'))] : null)))];
  inhalt.replaceChildren(h('div', { class: 'lootseite' },
    h('div', { class: 'lootbuehne' }, amBoden ? [boden(neu), wahlleiste(), legende()] : [uebersicht(), wahlleiste()]),
    h('div', { class: 'lootregler' }, regler)));
  inhalt.scrollTop = scroll[0];
  document.querySelector('.lootregler').scrollTop = zeigeSchritte ? 0 : scroll[1];
}

export async function zeichneLootfilter(neueLage) {
  lage = neueLage;
  if (!wissen || !klassen) $('inhalt').replaceChildren(h('p', { class: 'leer' }, T('Spieldaten werden geladen …')));
  try { [wissen, klassen, daten, grundlage] = await Promise.all([holeWissen(), holeKlassen(), api('/api/lootfilter'), api('/api/lootgrundlage')]); materialklasse = materialklassen(grundlage); sonderlinge = new Set(grundlage.regeln.filter((r) => /^(exoticbases|chancing)$/.test(r.typ)).flatMap((r) => r.zeilen.flat()).filter((z) => z.startsWith('BaseType')).flatMap((z) => [...z.matchAll(/"([^"]+)"/g)].map(([, n]) => n))); }
  catch (x) { if (lage.istOffen('loot')) $('inhalt').replaceChildren(h('p', { class: 'warnung' }, x.message)); return; }
  if (!lage.istOffen('loot')) return;
  e ??= daten.einstellungen;
  rechne();
  const neu = beuteLiga !== lage.liga || !beute.length;
  if (neu) wuerfleBeute();
  zeichne(neu);
}
