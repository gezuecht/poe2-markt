// Suchmaske. Passende Uniques stehen direkt darunter, die einzelnen Angebote zeigt die offizielle Handelsseite.
import { holeStats, holeWissen } from './daten.js';
import { $, api, h, liesZahl, melde, oeffneAngebote, speicher } from './dom.js';
import { namen, passt, suchtext } from './format.js';
import { moeglich } from './item.js';
import { bild, geld, uniqueKarte, waehrungsbild, waehrungsname, waehrungswahl } from './karten.js';
import { PLAETZE } from './plan.js';
import { ARTEN, HANDELSARTEN, JE_STUECK, SELTENHEITEN, SORTIERUNG, WERTE, istLeer, klassenZu, knappDaneben, leereMaske, passendeUniques, pruefeMaske, statPasst, suchlink } from './suche.js';
import { T, gegenstandText, komma, statText } from './sprache.js';

const HERKUNFT = { implicit: T('Implizit'), enchant: T('Verzauberung'), augment: T('Rune/Seelenkern'), fractured: T('Fraktioniert'), desecrated: T('Entweiht'), crafted: T('Gefertigt'), sanctum: T('Relikt') };
const WEITERE = WERTE.filter(([id]) => id !== 'bedarf');
const gesetzt = (id) => Number.isFinite(maske.werte[id]?.min) || Number.isFinite(maske.werte[id]?.max);

let maske = letzteMaske();
let name = '';
let suchen = [];
let stats = null;
let basen = null;
let wissen = null; // für die möglichen Werte, wird im Hintergrund geladen
let planziel = null; // { platz, name }: hierhin legt der Planer das Gesuchte
let lage = null; // { liga, kurse, uniques, einheit }
let durchgang = 0; // zählt die Trefferlisten, damit eine alte nicht weiterwächst
let sortierung = SORTIERUNG[speicher('sortierung')] ? speicher('sortierung') : 'billig';
const BELIEBT = [[T('Leben'), '# to maximum Life'], [T('Wille'), '# to Spirit'], [T('Energieschild'), '# to maximum Energy Shield'], [T('Feuerwiderstand'), '#% to Fire Resistance'], [T('Kältewiderstand'), '#% to Cold Resistance'], [T('Blitzwiderstand'), '#% to Lightning Resistance'],
  [T('Chaoswiderstand'), '#% to Chaos Resistance'], [T('Alle Elementarwiderstände'), '#% to all Elemental Resistances'], [T('Bewegungstempo'), '#% increased Movement Speed'], [T('Angriffstempo'), '#% increased Attack Speed'], [T('Zaubertempo'), '#% increased Cast Speed'], [T('Zauberschaden'), '#% increased Spell Damage'], [T('Physischer Schaden'), '#% increased Physical Damage']];

function letzteMaske() {
  try { return pruefeMaske(JSON.parse(speicher('maske'))); } catch { return leereMaske(); }
}
const merke = () => { speicher('maske', JSON.stringify(maske)); hinweis(''); zeichnePreishinweis(); zeichneDpshinweis(); zeichneTreffer(); };
const hinweis = (text) => { const e = $('hinweis'); if (e) e.textContent = text; };

export const holeLevel = () => maske.werte.bedarf?.max ?? null;
export const setzeLevel = (w) => { maske.werte.bedarf = { min: null, max: w }; merke(); };
/** Öffnet die Suche mit vorbelegter Maske. "genau" übernimmt sie unverändert, sonst bleibt das eigene Level erhalten. */
export function starteSuche(teil, ziel = null, genau = false) {
  const level = ziel?.level ?? holeLevel();
  maske = structuredClone({ ...leereMaske(), ...teil, ...(genau ? {} : { werte: level ? { bedarf: { min: null, max: level } } : {} }) });
  planziel = ziel;
  name = '';
  merke();
  lage.wechsle('suche');
}

export async function ladeSuchen() { suchen = await api('/api/suchen'); }

async function ladeStats() {
  if (stats) return stats;
  stats = await holeStats();
  return stats;
}

/** Ein echtes Bild als Symbol für die Art: das erste Unique dieser Art aus der Preisliste. */
function symbol(art) {
  const klassen = klassenZu(art);
  const i = lage.uniques.find((x) => x.bild && klassen.includes(x.klasse));
  return i ? bild(i.bild, '', 'symbol') : null;
}

const reihe = (label, knoepfe, klasse = '') => h('div', { class: `reiter ${klasse}`, role: 'group', 'aria-label': label },
  knoepfe.map(([text, an, f, extra, klasseKnopf]) => h('button', { type: 'button', class: [an ? 'an' : '', klasseKnopf ?? ''].join(' ').trim() || null, 'aria-pressed': String(an), onclick: () => { f(); merke(); zeichneSuchmaske(lage); } }, extra, text)));

function artReiter() {
  const aktiv = ARTEN.find(([, id, l]) => id === maske.art || l.some(([i]) => i === maske.art));
  const nimm = (id) => () => { maske.art = id; if (id) maske.gegenstand = null; };
  return [
    reihe(T('Art'), [[T('Alles'), !maske.art, nimm('')], ...ARTEN.map((a) => [a[0], a === aktiv, nimm(a[1]), symbol(a[1])])]),
    aktiv?.[2].length ? reihe(T('Genauer'), [[T('Alle'), maske.art === aktiv[1], nimm(aktiv[1])], ...aktiv[2].map(([id, text]) => [text, maske.art === id, nimm(id), symbol(id)])], 'unter') : null,
  ];
}

const seltenheitReiter = () => reihe(T('Seltenheit'), SELTENHEITEN.map(([id, text]) => [text, maske.seltenheit === id, () => {
  maske.seltenheit = id;
  if (maske.gegenstand?.name && id !== 'unique') maske.gegenstand = null; // ein Unique gibt es nur einzigartig
}, null, `selten-${id || T('alle')}`]));

/** Namen: Uniques der Liga und Basistypen. */
async function ladeNamen() {
  basen ??= (await api('/api/basen')).map((b) => ({ name: null, typ: b.name, de: b.de ?? b.name, text: namen(b)[0], zusatz: namen(b)[1] ?? T('Basistyp'), such: suchtext(b) }));
  const uniques = new Map(lage.uniques.map((i) => [`${i.name}|${i.basis}`, { name: i.name, typ: i.basis, de: i.de ?? i.name, text: namen(i)[0], zusatz: [namen(i)[1], lage.sprache === 'de' ? i.basisDe ?? i.basis : i.basis].filter(Boolean).join(' · '), such: i.such }]));
  return [...uniques.values(), ...basen];
}

/** Eingabefeld mit Vorschlägen; "finde" liefert die Treffer, "zeile" ihre Darstellung. */
function vorschlagsfeld({ platzhalter, label, finde, zeile, nimm, klasse = '', nichts = T('Nichts gefunden. Versuch es mit weniger Wörtern.') }) {
  const liste = h('div', { class: 'vorschlaege', hidden: true });
  let treffer = [];
  const eingabe = h('input', { type: 'text', autocomplete: 'off', placeholder: platzhalter, 'aria-label': label });
  const zeige = async () => {
    const text = eingabe.value.trim();
    if (!text) { liste.hidden = true; treffer = []; return; }
    let gefunden;
    try { gefunden = await finde(text); } catch (e) { melde(e.message); return; }
    if (document.activeElement !== eingabe || eingabe.value.trim() !== text) return;
    treffer = gefunden.slice(0, 30);
    liste.replaceChildren(...(treffer.length ? treffer.map((s) => h('button', { type: 'button', onpointerdown: (e) => e.preventDefault(), onclick: () => nimm(s) }, zeile(s)))
      : [h('p', { class: 'leise' }, nichts)]));
    liste.hidden = false;
  };
  eingabe.addEventListener('input', zeige);
  eingabe.addEventListener('focus', zeige);
  eingabe.addEventListener('blur', () => { liste.hidden = true; });
  eingabe.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && eingabe.value.trim()) { e.preventDefault(); if (!liste.hidden && treffer.length) nimm(treffer[0]); }
    if (e.key === 'Escape') liste.hidden = true;
  });
  return h('div', { class: `statsuche ${klasse}` }, eingabe, liste);
}

function gegenstandFeld() {
  const g = maske.gegenstand;
  if (g) return h('div', { class: 'gewaehlt' }, h('strong', {}, gegenstandText(g)), h('button', { type: 'button', class: 'zu', 'aria-label': T`${gegenstandText(g)} entfernen`, onclick: () => { maske.gegenstand = null; merke(); zeichneSuchmaske(lage); } }, '✕'));
  const beginnt = (s, text) => [s.text, s.zusatz].some((n) => n.toLowerCase().startsWith(text.toLowerCase()));
  return h('label', { class: 'suchbegriff' }, h('span', {}, T('Suchbegriff'), h('span', { class: 'leise klein' }, T('kann leer bleiben'))), vorschlagsfeld({
    platzhalter: T('Name eingeben, z. B. Bestie'), label: T('Suchbegriff: Name des Gegenstands'), klasse: 'lupe',
    nichts: T('Nichts gefunden. Manche Namen heißen im Spiel anders: Versuch nur ein Wort daraus oder den englischen Namen.'),
    finde: async (text) => (await ladeNamen()).filter((s) => passt(s.such, text)).sort((a, b) => beginnt(b, text) - beginnt(a, text) || a.text.length - b.text.length),
    zeile: (s) => h('span', {}, s.text, h('div', { class: 'leise klein' }, s.zusatz)),
    nimm: (s) => {
      maske.gegenstand = { name: s.name, typ: s.typ, text: s.de };
      maske.art = '';
      if (s.name) maske.seltenheit = 'unique'; else if (maske.seltenheit === 'unique') maske.seltenheit = '';
      merke(); zeichneSuchmaske(lage);
    },
  }));
}

function zahlenfeld(wert, setze, attr) {
  return h('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', value: wert === null || wert === undefined ? '' : komma(wert), ...attr,
    oninput: (e) => {
      const text = e.target.value.trim();
      const w = text ? liesZahl(text) : null;
      const ok = w === null || Number.isFinite(w);
      e.target.setCustomValidity(ok ? '' : T('Bitte eine Zahl eingeben, zum Beispiel 80 oder 1,5.'));
      if (ok) { setze(w); merke(); }
    } });
}

/** Was die Preisangabe bedeutet; ändert sich beim Tippen mit. */
function zeichnePreishinweis() {
  const { max, waehrung } = maske.preis;
  const divine = max > 0 && lage.kurse.exalted > 0 ? max / lage.kurse.exalted : 0;
  $('preishinweis')?.replaceChildren(...(max === null ? [T('Ohne Zahl zählt jeder Preis.')] : waehrung ? [T('Nur Angebote in dieser Währung.')]
    : [T('Angebote in jeder Währung, umgerechnet in '), waehrungsbild('exalted', lage), ` ${waehrungsname('exalted', lage, 2)}`, ...(divine >= 1 ? [T(', das sind etwa '), geld(divine, lage, { einheit: 'divine' })] : [])]).filter(Boolean));
}

/** Die Handelsseite rechnet physischen Schaden auf 20 % Qualität hoch (so auch Exiled Exchange 2), das Spiel zeigt den echten Wert. */
function zeichneDpshinweis() {
  const min = Math.max(maske.werte.dps?.min ?? 0, maske.werte.pdps?.min ?? 0);
  $('dpshinweis')?.replaceChildren(min > 0 ? T`Die Handelsseite zählt physischen Schaden offenbar so, als hätte die Waffe schon 20 % Qualität. Ohne Qualität hat sie im Spiel weniger. Willst du sicher ${komma(min)}, trag ${Math.ceil(min * 1.2)} ein.` : '');
}

function vonBis([id, label]) {
  const setze = (feld) => (w) => { maske.werte[id] = { min: null, max: null, ...maske.werte[id], [feld]: w }; };
  return h('div', { class: 'feld' }, h('span', {}, label), h('div', { class: 'vonbis' },
    zahlenfeld(maske.werte[id]?.min, setze('min'), { placeholder: T('von'), 'aria-label': T`${label} von` }),
    zahlenfeld(maske.werte[id]?.max, setze('max'), { placeholder: T('bis'), 'aria-label': T`${label} bis` })));
}

/** Beste Treffer zuerst: normale Eigenschaften vor Sonderformen, kurze Texte vor langen. */
function sucheStats(text) {
  const rang = (s) => (s.art === 'explicit' ? 0 : s.art === 'implicit' ? 1 : 2);
  return stats.filter((s) => passt(s.such, text)).sort((a, b) => rang(a) - rang(b) || statText(a).length - statText(b).length);
}

const statSuche = () => vorschlagsfeld({
  platzhalter: T('Eigenschaft eingeben, z. B. maximales Leben oder Feuerwiderstand'), label: T('Eigenschaft suchen'),
  finde: async (text) => { await ladeStats(); return sucheStats(text); },
  zeile: (s) => h('span', {}, statText(s), HERKUNFT[s.art] ? h('span', { class: 'leise' }, ` (${HERKUNFT[s.art]})`) : null, s.de && lage.sprache === 'de' ? h('div', { class: 'leise klein' }, s.en) : null),
  nimm: nimmStat,
});

function nimmStat(s) {
  if (maske.stats.length >= 20) { hinweis(T('Höchstens 20 Eigenschaften sind möglich.')); return; }
  if (maske.stats.some((x) => x.en === s.en && x.art === s.art)) { hinweis(T('Diese Eigenschaft ist schon dabei.')); return; }
  maske.stats.push({ text: s.de ?? s.en, en: s.en, art: s.art, ids: s.ids, weitere: s.weitere, min: null, max: null });
  merke(); zeichneStats();
  [...$('stats').querySelectorAll('.statzeile')].at(-1)?.querySelector('input').focus();
}

const beliebtArt = (en) => (/Resist/.test(en) ? T('Widerstand') : /^# to/.test(en) ? T('Überleben') : T('Schaden, Tempo'));
const beliebt = () => h('div', { class: 'schnellgruppen' }, [...Map.groupBy(BELIEBT.filter(([, en]) => !maske.stats.some((s) => s.en === en)), ([, en]) => beliebtArt(en))].map(([titel, l]) => h('div', { class: 'schnellwahl', role: 'group', 'aria-label': titel }, h('span', {}, titel), l.map(([text, en]) =>
  h('button', { type: 'button', onclick: async () => {
    try { const s = (await ladeStats()).find((x) => x.en === en && x.art === 'explicit'); if (s) nimmStat(s); else hinweis(T`„${text}“ fehlt gerade in der Liste.`); } catch (e) { melde(e.message); }
  } }, `+ ${text}`)))));

/** "möglich bis 35": was seltene Gegenstände der gewählten Art höchstens haben können. */
function hoechstwert(s) {
  if (!wissen || !maske.art || s.art !== 'explicit' || !['', 'rare', 'magic'].includes(maske.seltenheit)) return null;
  const klassen = klassenZu(maske.art);
  const saetze = new Set(wissen.basen.filter((b) => klassen.includes(b.klasse) && b.satz !== null).map((b) => b.satz));
  const l = [...saetze].map((nr) => moeglich(s, wissen.saetze[nr], wissen.gruppen)).filter(Boolean);
  if (!l.length) return maske.seltenheit ? T('kommt auf dieser Art normalerweise nicht vor') : null;
  return T`auf seltenen Items möglich: ${komma(Math.min(...l.map((x) => x.von)))} bis ${komma(Math.max(...l.map((x) => x.hoechstens)))}`;
}

function zeichneStats() {
  if (!wissen && maske.stats.length) holeWissen().then((w) => { wissen = w; if ($('stats') && !$('stats').contains(document.activeElement)) zeichneStats(); }).catch(() => {});
  const n = maske.stats.length;
  if (maske.mindestens >= n) maske.mindestens = null;
  $('stats').replaceChildren(...[
    statSuche(), beliebt(),
    ...maske.stats.map((s, i) => h('div', { class: 'statzeile' },
      h('span', {}, statText(s), HERKUNFT[s.art] ? h('span', { class: 'leise' }, ` (${HERKUNFT[s.art]})`) : null, hoechstwert(s) ? h('div', { class: 'leise klein' }, hoechstwert(s)) : null),
      zahlenfeld(s.min, (w) => { s.min = w; }, { placeholder: T('von'), 'aria-label': T`${statText(s)} von` }),
      zahlenfeld(s.max, (w) => { s.max = w; }, { placeholder: T('bis'), 'aria-label': T`${statText(s)} bis` }),
      h('button', { type: 'button', class: 'zu', title: T('Entfernen'), 'aria-label': T`${statText(s)} entfernen`, onclick: () => { maske.stats.splice(i, 1); merke(); zeichneStats(); } }, '✕'))),
    n > 1 ? h('label', { class: 'haken' }, T('Davon müssen passen:'), h('select', { onchange: (e) => { maske.mindestens = Number(e.target.value) || null; merke(); } },
      h('option', { value: '' }, T('alle')), Array.from({ length: n - 1 }, (_, i) => n - 1 - i).map((k) => h('option', { value: String(k), selected: k === maske.mindestens }, T`mindestens ${k}`)))) : null,
    n ? h('label', { class: 'haken' }, h('input', { type: 'checkbox', checked: maske.alleHerkunft, onchange: (e) => { maske.alleHerkunft = e.target.checked; merke(); } }),
      h('span', {}, T('Auch fraktionierte, entweihte und gefertigte Eigenschaften mitsuchen'))) : null,
  ].filter(Boolean));
}

/** Legt ein Unique in den Planer, auf den gerade gesuchten Platz, wenn es dorthin passt. */
async function planeHier(u) {
  const passt = planziel && PLAETZE.find(([p]) => p === planziel.platz)[2].some((a) => klassenZu(a).includes(u.klasse));
  const ziel = passt ? planziel.platz : null;
  await lage.planeUnique(u, ziel);
  if (ziel) { planziel = null; lage.wechsle('planer'); }
}

function zielleiste(pruefe) {
  if (!planziel) return null;
  return h('div', { class: 'zielleiste' }, h('strong', {}, T`Für deinen Plan: ${planziel.name}`), h('div', { class: 'klein' }, T('Nimm rechts ein Unique mit „+ Plan“ oder leg diese Suche als Wunsch ab.')),
    h('div', { class: 'reiter unter' }, h('button', { type: 'button', class: 'an', onclick: async () => { if (!pruefe()) return; const p = planziel.platz; planziel = null; await lage.lege(p, pruefeMaske(maske)); lage.wechsle('planer'); } }, T('Suche als Wunsch ablegen')), h('button', { type: 'button', onclick: () => { planziel = null; zeichneSuchmaske(lage); } }, T('Abbrechen'))));
}

/** Uniques mit bekanntem Preis, sofort beim Eingeben. */
function zeichneTreffer() {
  const ziel = $('treffer-liste');
  if (!ziel) return;
  const meiner = ++durchgang;
  $('zutreffern').hidden = true;
  const leer = (titel, text) => ziel.replaceChildren(h('div', { class: 'leerbild' }, h('h2', {}, titel), h('p', {}, text)));
  let l;
  try {
    if (istLeer(maske)) { leer(T('Was suchst du?'), T('Wähl links Art, Seltenheit oder Eigenschaften aus. Passende Uniques erscheinen sofort hier.')); return; }
    l = passendeUniques(lage.uniques, maske, lage.kurse);
  } catch (e) { leer(T('So geht es nicht'), e.message); return; }
  if (l === null) {
    leer(T('Bereit für die Handelsseite'), T('Normale, magische und seltene Gegenstände sind alle verschieden, deshalb gibt es dafür keine Preisliste. „Angebote suchen“ öffnet sie mit deinen Angaben auf der offiziellen Handelsseite.'));
    return;
  }
  const link = (i) => suchlink(lage.liga, { ...maske, art: '', seltenheit: 'unique', gegenstand: { name: i.name, typ: i.basis, text: i.name }, verderbt: i.verderbt ? 'true' : maske.verderbt });
  const ungeprueft = WEITERE.filter(([id]) => JE_STUECK.includes(id) && gesetzt(id)).map(([, text]) => text);
  const nah = knappDaneben(lage.uniques, maske, lage.kurse);
  const karte = (knapp) => (i) => uniqueKarte(i, { lage, link: link(i), plane: planeHier, werte: WEITERE.map(([id]) => id).filter(gesetzt), knapp, trifft: (m) => maske.stats.some((s) => s.en && statPasst(m.text, s)) });
  /** Alle Treffer; die ersten sofort, der Rest in Häppchen gleich danach, damit das Tippen nicht hakt. */
  const karten = (liste, knapp = false) => {
    const feld = h('div', { class: 'karten' }, liste.slice(0, 24).map(karte(knapp)));
    const weiter = (ab) => { if (ab < liste.length) setTimeout(() => { if (meiner !== durchgang) return; feld.append(...liste.slice(ab, ab + 48).map(karte(knapp))); weiter(ab + 48); }, 0); };
    weiter(24);
    return feld;
  };
  l.sort(SORTIERUNG[sortierung][1]);
  $('zutreffern').hidden = !l.length;
  $('zutreffern').textContent = `${l.length} ${l.length === 1 ? 'Unique' : 'Uniques'} ↓`;
  if (!l.length && nah.length) {
    ziel.replaceChildren(h('div', { class: 'trefferkopf' }, h('h2', {}, T('So viel hat normal kein Unique'))),
      h('p', { class: 'warnung' }, T('Einzelne Stücke haben trotzdem mehr, zum Beispiel verderbte mit einer Zusatzeigenschaft. Die findest du über „Angebote suchen“.')),
      h('p', { class: 'leise' }, T('Diese kommen mit ihren normalen Werten am nächsten dran. Der übliche Preis gilt für normale Stücke, stärkere kosten meist mehr.')), karten(nah.slice(0, 6), true));
    return;
  }
  ziel.replaceChildren(...[
    h('div', { class: 'trefferkopf' }, h('h2', {}, l.length === 1 ? T('1 passendes Unique') : T`${l.length} passende Uniques`),
      h('select', { 'aria-label': T('Sortierung'), onchange: (e) => { sortierung = e.target.value; speicher('sortierung', sortierung); zeichneTreffer(); } }, Object.entries(SORTIERUNG).map(([id, [text]]) => h('option', { value: id, selected: id === sortierung }, text)))),
    ungeprueft.length ? h('p', { class: 'warnung' }, T`In dieser Liste nicht berücksichtigt: ${ungeprueft.join(', ')}. Das prüft erst die Handelsseite.`) : null,
    nah.length ? h('p', { class: 'leise klein' }, T('Gerechnet mit den normalen Werten. Einzelne Stücke anderer Uniques können auch so viel haben, die findest du über „Angebote suchen“.')) : null,
    l.length ? karten(l)
      : h('div', { class: 'leerbild' }, h('p', {}, maske.seltenheit === 'unique' ? T('Kein Unique passt zu allen Angaben. Nimm eine Eigenschaft oder einen Wert weg oder erhöh Level oder Preis.') : T('Kein Unique passt. Seltene Gegenstände findest du über „Angebote suchen“.'))),
  ].filter(Boolean));
}

function zeichneGespeicherte() {
  const aendere = async (pfad, optionen) => {
    try { suchen = await api(pfad, optionen); melde(); zeichneGespeicherte(); return true; } catch (e) { melde(T`Suche nicht gespeichert: ${e.message}`); return false; }
  };
  $('gespeichert').replaceChildren(...suchen.map((s) => h('span', {},
    h('button', { type: 'button', onclick: () => { maske = { ...leereMaske(), ...structuredClone(s.maske) }; name = s.name; merke(); melde(); zeichneSuchmaske(lage); } }, s.name),
    h('button', { type: 'button', title: T('Löschen'), 'aria-label': T`Suche ${s.name} löschen`, onclick: () => aendere(`/api/suchen?${new URLSearchParams({ name: s.name })}`, { method: 'DELETE' }) }, '✕'))));
  $('gespeichert').hidden = !suchen.length;
  return aendere;
}

export function zeichneSuchmaske(neueLage) {
  lage = neueLage;
  const pruefe = () => {
    try { if (istLeer(maske)) { hinweis(T('Bitte mindestens eine Sache auswählen oder eintragen.')); return false; } } catch (e) { hinweis(e.message); return false; }
    hinweis('');
    return true;
  };
  const namensfeld = h('input', { type: 'text', maxlength: '60', value: name, placeholder: T('z. B. Ring mit Leben'), 'aria-label': T('Name der Suche'), oninput: (e) => { name = e.target.value; } });
  const formular = h('form', { class: 'maske', onsubmit: (e) => {
    e.preventDefault();
    if (pruefe()) oeffneAngebote(suchlink(lage.liga, maske));
  } },
  zielleiste(pruefe),
  h('div', { id: 'gespeichert', class: 'gespeichert', 'aria-label': T('Gespeicherte Suchen') }),
  h('section', { class: 'block' }, h('h2', {}, T('Was suchst du?')), gegenstandFeld(),
    h('h3', {}, T('Art')), ...artReiter().filter(Boolean),
    h('h3', {}, T('Seltenheit')), seltenheitReiter()),
  h('section', { class: 'block' }, h('h2', {}, T('Für welches Level und Budget?')), h('div', { class: 'felder' },
    h('label', { class: 'feld' }, h('span', {}, T('Mein Level')),
      zahlenfeld(maske.werte.bedarf?.max, (w) => { maske.werte.bedarf = { min: null, max: w }; }, { placeholder: T('z. B. 25') })),
    h('label', { class: 'feld' }, h('span', {}, T('Preis höchstens')), zahlenfeld(maske.preis.max, (w) => { maske.preis.max = w; }, { placeholder: T('egal') }))),
    waehrungswahl(lage, maske.preis.waehrung, (w) => { maske.preis.waehrung = w; merke(); zeichneSuchmaske(lage); }, true), h('p', { id: 'preishinweis', class: 'leise klein geld' }),
    h('h3', {}, T('Wie willst du kaufen?')), reihe(T('Handelsart'), HANDELSARTEN.map(([id, text]) => [text, maske.handel === id, () => { maske.handel = id; }]), 'unter'),
    h('p', { class: 'leise klein' }, HANDELSARTEN.find(([id]) => id === maske.handel)[2])),
  h('section', { class: 'block' }, h('h2', {}, T('Was soll draufstehen?')),
  h('div', { id: 'stats' }),
  h('details', { open: Boolean(maske.verderbt) || WEITERE.some(([id]) => gesetzt(id)) },
    h('summary', {}, T('Weitere Werte: DPS, Rüstung, Energieschild, Fassungen, verderbt …')), h('div', { class: 'felder' }, WEITERE.map(vonBis)), h('p', { id: 'dpshinweis', class: 'leise klein', role: 'status' }),
    h('h2', {}, T('Verderbt')), reihe(T('Verderbt'), [['', T('Egal')], ['false', T('Nein')], ['true', T('Ja')]].map(([id, text]) => [text, maske.verderbt === id, () => { maske.verderbt = id; }]), 'unter'))),
  h('details', { class: 'block' }, h('summary', {}, T('Diese Suche für später speichern')), h('div', { class: 'speichern' }, namensfeld, h('button', { type: 'button', class: 'drehen', onclick: () => {
    if (formular.reportValidity() && pruefe()) sichere('/api/suchen', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, maske: pruefeMaske(maske) }) });
  } }, T('Speichern')))),
  h('div', { class: 'suchleiste' }, h('p', { id: 'hinweis', class: 'warnung', role: 'status' }), h('div', { class: 'absenden' }, h('button', { class: 'haupt' }, T('Angebote suchen ↗')),
    h('button', { type: 'button', class: 'zutreffern drehen', id: 'zutreffern', hidden: true, onclick: () => $('treffer-liste').scrollIntoView({ behavior: 'smooth' }) }),
    h('button', { type: 'button', class: 'leiser', onclick: () => { maske = leereMaske(); name = ''; merke(); melde(); zeichneSuchmaske(lage); } }, T('Alles leeren')),
    h('span', { class: 'leise klein' }, T('Öffnet die offizielle Handelsseite.')))));
  const scroll = $('inhalt').scrollTop;
  const scrollMaske = document.querySelector('.maske')?.scrollTop ?? 0;
  $('inhalt').replaceChildren(h('div', { class: 'suchseite' }, formular, h('section', { id: 'treffer-liste', 'aria-label': T('Treffer') })));
  const sichere = zeichneGespeicherte();
  zeichneStats();
  zeichnePreishinweis(); zeichneDpshinweis();
  zeichneTreffer();
  $('inhalt').scrollTop = scroll;
  formular.scrollTop = scrollMaske;
}
