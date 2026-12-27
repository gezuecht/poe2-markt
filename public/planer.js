// Charakter-Planer: Ausrüstung, Fertigkeiten, Kosten.
import { holeGespeicherten, importteil, wertetafel } from './builds.js';
import { holeKlassen, holeWissen } from './daten.js';
import { $, api, h, liesZahl, melde, nachKlick, speicher, toast } from './dom.js';
import { namen } from './format.js';
import { bild, buildkasten, eigenschaft, geld, waehrungsbild, waehrungsname } from './karten.js';
import { setzeKlasse, zeigeFertigkeiten } from './klasse.js';
import { tagName } from './passend.js';
import { PLAETZE, hinweise, istLevel, kosten, leererCharakter, maskeFuerUnique, platzFuer, platzName, pruefeCharakter, uniqueZu, vorschlag } from './plan.js';
import { bekannterCharakter, maskeFuerBesseres, trageEin } from './pob.js';
import { ARTEN, SELTENHEITEN, klassenZu, suchlink } from './suche.js';
import { holeLevel, setzeLevel, starteSuche } from './suchmaske.js';
import { GEBIET, T, gegenstandText } from './sprache.js';

let liste = [];
let id = speicher('charakter');
let daten = null;
let basen = [];
let lage = null;
const ui = { vorschlaege: {}, budget: '', offen: null, tags: null, extra: false, notiz: false, import: null };
const EXTRA = 10; // ab hier Fläschchen, Phiolen und Juwelen, die sind eingeklappt
const zeichneJetzt = () => { if (lage?.istOffen('planer')) zeichnePlaner(lage); };
const zeichneNeu = () => nachKlick(zeichneJetzt);

export const alleCharaktere = () => liste;
export const aktiverCharakter = () => liste.find((c) => c.id === id) ?? null;
export async function ladeCharaktere() { liste = await api('/api/charaktere'); if (!aktiverCharakter()) id = liste[0]?.id ?? null; }

async function sichere(c) {
  try {
    pruefeCharakter(c); // JSON macht aus einer ungültigen Zahl sonst still „keine Angabe“
    liste = await api('/api/charaktere', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(c) });
    id = c.id; speicher('charakter', id); melde();
    document.dispatchEvent(new Event('plan-geaendert'));
    return true;
  } catch (e) { melde(T`Plan nicht gespeichert: ${e.message}`); return false; }
}
// Schnelle Klicks nacheinander abarbeiten, sonst überschreibt einer den anderen.
let kette = Promise.resolve();
const nacheinander = (f) => { kette = kette.then(f, f); return kette; };
const aendere = (f) => nacheinander(async () => { const c = structuredClone(aktiverCharakter()); f(c); const ok = await sichere(c); zeichneNeu(); return ok; });

function aktiviere(c) {
  id = c?.id ?? null; speicher('charakter', id ?? '');
  Object.assign(ui, { vorschlaege: {}, offen: null, tags: null });
  if (c?.klasse) setzeKlasse(c.klasse);
  if (c?.level) setzeLevel(c.level);
}

const neu = (teil = {}) => ({ ...leererCharakter(), id: crypto.randomUUID(), klasse: speicher('klasse') || null, level: holeLevel(), ...teil });

/** Legt etwas auf einen Platz. Ohne Charakter wird einer angelegt. */
export const lege = (platz, maske, da = false) => nacheinander(async () => {
  const c = structuredClone(aktiverCharakter() ?? neu());
  const ersetzt = Boolean(c.plaetze[platz]);
  c.plaetze[platz] = { maske, da };
  if (await sichere(c)) toast(ersetzt ? T`${platzName(platz)} ersetzt im Plan „${c.name}“.` : T`${platzName(platz)} eingetragen im Plan „${c.name}“.`);
  zeichneNeu();
});
export function planeUnique(u, platz = null) {
  const wohin = platz ?? platzFuer(u.klasse, aktiverCharakter()?.plaetze ?? {});
  if (!wohin) { toast(T('Dafür gibt es im Planer keinen Platz.')); return null; }
  return lege(wohin, maskeFuerUnique(u));
}
export const planeFertigkeit = (f) => nacheinander(async () => {
  const c = structuredClone(aktiverCharakter() ?? neu());
  if (c.fertigkeiten.some((x) => x.id === f.id)) { toast(T('Diese Fertigkeit ist schon im Plan.')); return; }
  c.fertigkeiten.push({ id: f.id, helfer: [] });
  if (await sichere(c)) toast(T`„${namen(f)[0]}“ steht jetzt im Plan „${c.name}“.`);
  zeichneNeu();
});

/** Der Plan zu einer Klasse: der offene, wenn er passt, sonst der erste mit dieser Klasse. */
export const charakterFuer = (klasse) => { const c = aktiverCharakter(); return c && (!c.klasse || c.klasse === klasse) ? c : liste.find((x) => x.klasse === klasse) ?? null; };
const planFuer = (klasse) => (klasse ? structuredClone(charakterFuer(klasse.id) ?? neu({ klasse: klasse.id, name: liste.length ? namen(klasse)[0] : T('Mein Charakter') })) : structuredClone(aktiverCharakter() ?? neu()));

/** Nimmt eine Fertigkeit in den Plan der Klasse auf oder wieder heraus. */
export const schalteFertigkeit = (f, klasse) => nacheinander(async () => {
  const c = planFuer(klasse);
  const nr = c.fertigkeiten.findIndex((x) => x.id === f.id);
  if (nr < 0 && c.fertigkeiten.length >= 15) { toast(T('Mehr als 15 Fertigkeiten gehen nicht. Nimm erst eine heraus.')); return; }
  const [alt] = nr < 0 ? [] : c.fertigkeiten.splice(nr, 1);
  if (!alt) c.fertigkeiten.push({ id: f.id, helfer: [] });
  if (await sichere(c) && alt) {
    toast(T`„${namen(f)[0]}“ ist raus.`, [T('Zurückholen'), () => nacheinander(async () => {
      const x = structuredClone(liste.find((y) => y.id === c.id));
      if (!x || x.fertigkeiten.length >= 15 || x.fertigkeiten.some((y) => y.id === alt.id)) return;
      x.fertigkeiten.splice(nr, 0, alt);
      await sichere(x); zeichneNeu();
    })]);
  }
  zeichneNeu();
});

/** Merkt eine Unterstützungsgemme zu einer Fertigkeit oder nimmt sie wieder weg. Fehlt die Fertigkeit im Plan, kommt sie dazu. */
export const schalteHelfer = (f, helfer, klasse = null) => nacheinander(async () => {
  const c = planFuer(klasse);
  let e = c.fertigkeiten.find((x) => x.id === f.id);
  if (!e) {
    if (c.fertigkeiten.length >= 15) { toast(T('Mehr als 15 Fertigkeiten gehen nicht in einen Plan.')); return; }
    c.fertigkeiten.push(e = { id: f.id, helfer: [] });
  }
  if (e.helfer.includes(helfer)) e.helfer = e.helfer.filter((x) => x !== helfer);
  else if (e.helfer.length >= 5) { toast(T('Mehr als 5 Unterstützungsgemmen gehen nicht. Nimm erst eine weg.')); return; }
  else e.helfer.push(helfer);
  await sichere(c);
  zeichneNeu();
});

/** Öffnet „Build holen“, auf Wunsch gleich mit einem eingefügten Code oder Link. */
export function oeffneImport(eingang = null) { ui.import = { eingang }; }
const programm = window.chrome?.webview; // nur im eigenen Programmfenster: kann Path of Building öffnen
const oeffnePob = () => { oeffneImport(); programm?.postMessage('pob:oeffnen'); zeichneNeu(); };
export function pobFehlt() { if (ui.import) { ui.import.fehlt = true; zeichneNeu(); } }
/** Derselbe Charakter aus derselben Datei wie beim letzten Mal: Dann braucht es keine Rückfrage. */
const istDerselbe = (c, build) => Boolean(c?.werte?.eigen && c.werte.kennung && c.werte.kennung === build.kennung && c.werte.datei === build.datei);
/** Ein in Path of Building gespeicherter Build ist da, während der Bereich offen ist. */
function nimmGespeicherten(build) {
  programm?.postMessage('pob:da');
  Object.assign(ui.import, { build, fehler: '' });
  if (istDerselbe(bekannterCharakter(liste, build), build)) uebernimmBuild(build, 'auffrischen'); else zeichneNeu();
}
/** Kommt man in die App zurück und hat den offenen Charakter inzwischen neu gespeichert, frischt sie ihn auf. */
export async function frischeAuf() {
  const c = aktiverCharakter();
  if (!lage || !daten || ui.import || !c?.werte?.eigen || !c.werte.datei) return;
  const { build } = await holeGespeicherten(Date.parse(c.werte.stand) || 0).catch(() => ({}));
  if (build && !ui.import && aktiverCharakter()?.id === c.id && istDerselbe(c, build)) uebernimmBuild(build, 'auffrischen');
}
/** Legt den gelesenen Build als Charakter an oder frischt den vorhandenen auf. "art": eigen, auffrischen, nachbauen. */
const uebernimmBuild = (build, art) => nacheinander(async () => {
  const k = daten.klassen.find((x) => x.id === build.klasse);
  const a = k?.aufstieg.find((x) => x.id === build.aufstieg) ?? k;
  const grund = a ? namen(a, lage.sprache)[0] : T('Mein Charakter');
  const wunsch = (art === 'nachbauen' ? T`${grund} (Nachbau)` : grund).slice(0, 36);
  let name = wunsch;
  for (let n = 2; liste.some((x) => x.name === name); n++) name = `${wunsch} ${n}`;
  const alt = art === 'auffrischen' ? bekannterCharakter(liste, build) : null;
  const c = trageEin(alt ?? neu({ name, klasse: null, level: null }), build, { eigen: art !== 'nachbauen', uniques: lage.uniques, stand: new Date().toISOString() });
  if (!(await sichere(c))) return;
  aktiviere(c);
  const offen = Boolean(ui.import);
  ui.import = null;
  toast(alt ? T`„${c.name}“ ist auf dem neuesten Stand.` : T`„${c.name}“ ist im Planer.`);
  zeichneNeu();
  if (offen) $('inhalt').scrollTop = 0;
});

const alleFertigkeiten = () => [...daten.fertigkeiten, ...daten.klassen.flatMap((k) => k.vonSelbst)];
const artName = (art) => ARTEN.flatMap(([n, i, l]) => [[i, n], ...l]).find(([i]) => i === art)?.[1];

function beschreibe(maske) {
  const teile = [maske.gegenstand?.name ? null : SELTENHEITEN.find(([i]) => i === maske.seltenheit && i)?.[1], maske.gegenstand ? gegenstandText(maske.gegenstand) : artName(maske.art)];
  return teile.filter(Boolean).join(' · ') || T('Eigene Suche');
}

/** Öffnet die Suche für einen Platz. Erst beim Klick und nach dem Speichern nachsehen, sonst gilt ein eben eingetipptes Level nicht. */
const sucheFuer = (platz, name, teil, genau = false) => nacheinander(() => { const c = aktiverCharakter(); starteSuche(genau ? c.plaetze[platz]?.maske ?? teil : teil, { platz, name, level: c.level }, genau); });

function karte([platz, name, arten], c, klasse) {
  const p = c.plaetze[platz];
  const v = ui.vorschlaege[platz];
  const symbol = () => { const u = basen.find((x) => x.bild && klassenZu(platz === 'waffe' && klasse ? klasse.waffen[0] : platz === 'nebenhand' && klasse?.zubehoer.length ? klasse.zubehoer[0] : arten[0]).includes(x.klasse)); return bild(u?.bild, name, 'platzbild blass'); };
  if (!p && v) {
    return h('article', { class: 'platz vorschlag', style: `--ort: ${platz}` }, h('div', { class: 'platzname' }, name, h('span', { class: 'marke gut' }, T('Vorschlag'))), h('div', { class: 'platzinhalt' }, bild(v.item.bild, v.item.name, 'platzbild'),
      h('div', {}, h('strong', { class: 'selten-unique' }, namen(v.item, lage.sprache)[0]), h('div', { class: 'klein' }, geld(v.item.preis, lage)), v.gruende.length ? h('div', { class: 'leise klein' }, T`passt zu ${v.gruende.map(tagName).join(', ')}`) : h('div', { class: 'leise klein' }, T('tragbar für dein Level')))),
    h('div', { class: 'platzknoepfe' }, h('button', { type: 'button', onclick: async () => { delete ui.vorschlaege[platz]; await aendere((x) => { x.plaetze[platz] = { maske: maskeFuerUnique(v.item), da: false }; }); } }, T('Übernehmen')), h('button', { type: 'button', onclick: () => { delete ui.vorschlaege[platz]; zeichneNeu(); } }, T('Nein'))));
  }
  if (!p) {
    const art = platz === 'waffe' && klasse ? klasse.waffen[0] : platz === 'nebenhand' ? klasse?.zubehoer[0] ?? 'armour.shield' : arten[0];
    return h('article', { class: 'platz leerplatz', style: `--ort: ${platz}` }, h('div', { class: 'platzname' }, name), h('div', { class: 'platzinhalt' }, symbol(), h('span', { class: 'leise' }, T('noch leer'))),
      h('div', { class: 'platzknoepfe' }, h('button', { type: 'button', onclick: () => sucheFuer(platz, name, { art, seltenheit: '' }) }, T('Aussuchen'))));
  }
  const u = uniqueZu(p.maske, lage.uniques);
  const basis = p.teil && basen.find((b) => b.name === p.teil.basis);
  let link = null;
  try { link = suchlink(lage.liga, p.maske); } catch { /* unvollständige Suche */ }
  return h('article', { class: `platz belegt-${p.maske.seltenheit || 'normal'}${p.da ? ' erledigt' : ''}`, style: `--ort: ${platz}` }, h('div', { class: 'platzname' }, name, h('label', {}, h('input', { type: 'checkbox', checked: p.da, onchange: (e) => aendere((x) => { x.plaetze[platz].da = e.target.checked; }) }), T('hab ich'))),
    h('div', { class: 'platzinhalt' }, u ? bild(u.bild, u.name, 'platzbild') : basis ? bild(basis.bild, basis.name, 'platzbild') : symbol(), h('div', {}, h('strong', { class: `selten-${p.maske.seltenheit || 'normal'}` }, u ? namen(u, lage.sprache)[0] : p.teil?.name ?? beschreibe(p.maske)),
      p.teil?.name && basis ? h('div', { class: 'leise klein' }, namen(basis, lage.sprache)[0]) : null,
      u ? h('div', { class: 'klein' }, p.da ? '' : geld(u.preis, lage), h('span', { class: 'leise' }, `${p.da ? '' : ' · '}${u.stufe ? T`ab Level ${u.stufe}` : T('Level nicht angegeben')}`)) : null,
      p.maske.stats.length ? h('ul', { class: 'mods klein' }, p.maske.stats.slice(0, 6).map((s) => h('li', {}, eigenschaft(s, p.da)))) : null)),
    h('div', { class: 'platzknoepfe' }, link && !p.da ? h('a', { href: link, target: '_blank', rel: 'noopener noreferrer' }, T('Angebote ↗')) : null,
      p.da && p.maske.stats.length ? h('button', { type: 'button', onclick: () => sucheFuer(platz, name, maskeFuerBesseres(p.maske)) }, T('Besseres suchen')) : null,
      h('button', { type: 'button', onclick: () => sucheFuer(platz, name, p.maske, true) }, T('Ändern')), h('button', { type: 'button', 'aria-label': T`${name} leeren`, onclick: () => aendere((x) => { delete x.plaetze[platz]; }) }, T('Leeren'))));
}

function fertigkeitenteil(c, klasse) {
  if (!klasse) return [];
  const alle = alleFertigkeiten();
  const hin = (f) => { setzeKlasse(klasse.id); zeigeFertigkeiten(f?.id); lage.wechsle('klasse'); };
  return [buildkasten({ eintraege: c.fertigkeiten.map((e) => ({ f: alle.find((x) => x.id === e.id), helfer: e.helfer.map((x) => ({ id: x, name: '?', ...daten.helfer[x] })) })).filter((e) => e.f), titel: T('Dein Build'), lage,
    hinweis: c.fertigkeiten.length ? T('Danach sucht die App in Schritt 2 passende Ausrüstung aus.') : T('Noch leer. Such dir deine Skills aus, dann findet die App in Schritt 2 passende Ausrüstung.'),
    knopf: h('button', { type: 'button', class: 'haupt', onclick: () => hin() }, c.fertigkeiten.length ? T('Skills ändern') : T('Skills aussuchen')), ansehen: hin, frei: () => hin(), heraus: (f) => schalteFertigkeit(f, klasse), helferHeraus: (f, s) => schalteHelfer(f, s, klasse) })];
}

function vorschlagsteil(c, klasse) {
  if (!klasse) return null;
  const gewaehlt = c.fertigkeiten.map((f) => alleFertigkeiten().find((x) => x.id === f.id)).filter(Boolean);
  const tags = [...new Set(gewaehlt.flatMap((f) => f.tags))].filter((t) => !['area', 'trigger', 'persistent', 'duration', 'buff'].includes(t));
  const feld = h('input', { type: 'text', inputmode: 'decimal', value: ui.budget, placeholder: T('z. B. 20'), 'aria-label': T`Budget in ${waehrungsname('exalted', lage)}`, oninput: (e) => { ui.budget = e.target.value; } });
  const los = () => nacheinander(() => {
    const w = liesZahl(ui.budget || '0');
    if (!(w > 0) || !lage.kurse.exalted) { toast(T('Bitte ein Budget größer als 0 eintragen.')); return; }
    ui.vorschlaege = vorschlag(aktiverCharakter(), klasse, lage.uniques, tags, w / lage.kurse.exalted);
    if (!Object.keys(ui.vorschlaege).length) toast(T('Für dieses Budget passt gerade kein Unique auf die leeren Plätze.'));
    zeichneNeu();
  });
  const n = Object.keys(ui.vorschlaege).length;
  return h('form', { class: 'kasten', onsubmit: (e) => { e.preventDefault(); los(); } }, h('h4', {}, T('Keine Idee? Lass dir etwas vorschlagen')),
    h('p', { class: 'leise klein' }, tags.length ? T`Sag, was du ausgeben willst. Die App sucht dafür Uniques, die du tragen kannst und die zu deinen Fertigkeiten passen könnten (${tags.slice(0, 6).map(tagName).join(', ')}).` : T('Sag, was du ausgeben willst. Die App sucht dafür Uniques, die du mit deinem Level tragen kannst. Mit eingetragenen Fertigkeiten werden die Vorschläge passender.'), T(' Den Schaden berechnet sie nicht.')),
    h('div', { class: 'absenden' }, h('label', { class: 'haken' }, 'Budget', feld, waehrungsbild('exalted', lage), waehrungsname('exalted', lage, 2)), h('button', { class: 'drehen' }, T('Vorschläge holen')),
      n ? h('button', { type: 'button', class: 'haupt', onclick: async () => { const v = ui.vorschlaege; ui.vorschlaege = {}; await aendere((x) => { for (const [platz, t] of Object.entries(v)) x.plaetze[platz] = { maske: maskeFuerUnique(t.item), da: false }; }); } }, T`Alle ${n} übernehmen`) : null,
      n ? h('button', { type: 'button', class: 'leiser', onclick: () => { ui.vorschlaege = {}; zeichneNeu(); } }, T('Verwerfen')) : null));
}

function kopf(c) {
  const klasse = daten.klassen.find((k) => k.id === c.klasse);
  const wahl = (label, wert, werte, nimm) => h('label', { class: 'feld' }, h('span', {}, label), h('select', { onchange: (e) => nimm(e.target.value || null) }, h('option', { value: '' }, T('offen')), werte.map((x) => h('option', { value: x.id, selected: x.id === wert }, namen(x, lage.sprache)[0]))));
  const setze = async (w) => { if (await aendere((x) => { x.klasse = w; x.aufstieg = null; }) && w) setzeKlasse(w); };
  return [klasse ? null : h('div', { class: 'klassenfrage' }, h('strong', {}, T('Welche Klasse spielst du?')), h('div', { class: 'reiter unter' }, daten.klassen.map((x) => h('button', { type: 'button', onclick: () => setze(x.id) }, namen(x, lage.sprache)[0])))),
  h('div', { class: 'felder' }, h('label', { class: 'feld' }, h('span', {}, 'Name'), h('input', { type: 'text', maxlength: '40', value: c.name, onchange: (e) => aendere((x) => { x.name = e.target.value; }) })),
    klasse ? wahl(T('Klasse'), c.klasse, daten.klassen, setze) : null, klasse ? wahl(T('Aufstiegsklasse'), c.aufstieg, klasse.aufstieg, (w) => aendere((x) => { x.aufstieg = w; })) : null,
    h('label', { class: 'feld' }, h('span', {}, 'Level'), h('input', { type: 'text', inputmode: 'numeric', value: c.level ?? '', placeholder: T('z. B. 25'), onchange: (e) => {
      const w = e.target.value.trim() ? liesZahl(e.target.value) : null;
      if (istLevel(w)) setzeLevel(w); // sofort, denn der nächste Klick öffnet vielleicht schon die Suche oder die Klasse
      aendere((x) => { x.level = w; });
    } })))];
}

/** Die Werte aus Path of Building mit Datum und Knopf zum Auffrischen. */
function werteteil(c) {
  if (!c.werte) return null;
  const stand = new Date(c.werte.stand);
  return h('section', { class: 'kasten wertekasten' }, wertetafel(c.werte, alleFertigkeiten(), lage),
    h('p', { class: 'leise klein' }, Number.isNaN(stand.getTime()) ? null : T`Berechnet von Path of Building, eingelesen am ${stand.toLocaleDateString(GEBIET)}.`, ' ', c.werte.eigen ? T('Hast du etwas gewechselt, klick dort noch einmal auf „Items and Skills“ und speicher. Der Rest geht von selbst.') : T('Das sind die Werte des Vorbilds.'), ' ',
      h('button', { type: 'button', class: 'leiser', onclick: programm && c.werte.eigen ? oeffnePob : () => { oeffneImport(); zeichneNeu(); } }, c.werte.eigen ? T('Auffrischen') : T('Neu holen'))));
}

const schritt = (nr, titel, text, ...inhalt) => h('section', { class: 'schritt', id: `schritt-${nr}` }, h('h2', {}, h('span', { class: 'nummer', 'aria-hidden': 'true' }, nr), titel), h('p', { class: 'leise' }, text), ...inhalt);

/** Alles, was geplant, aber noch nicht vorhanden ist. */
function einkaufsliste(c, k) {
  const offen = PLAETZE.filter(([id]) => c.plaetze[id] && !c.plaetze[id].da);
  if (!offen.length) return h('p', { class: 'kasten' }, k.da ? T('Alles da, was du geplant hast.') : T('Noch leer. Sobald du oben etwas aussuchst, steht es hier.'));
  return h('div', {}, h('ul', { class: 'einkauf' }, offen.map(([id, name]) => {
    const { maske } = c.plaetze[id];
    const u = uniqueZu(maske, lage.uniques);
    let link = null;
    try { link = suchlink(lage.liga, maske); } catch { /* unvollständige Suche */ }
    return h('li', {}, h('span', { class: 'leise klein' }, name), h('strong', { class: `selten-${maske.seltenheit || 'normal'}` }, u ? namen(u, lage.sprache)[0] : beschreibe(maske)), h('span', { class: u ? 'preis' : 'leise klein' }, u ? geld(u.preis, lage) : T('kein üblicher Preis')),
      h('span', { class: 'platzknoepfe' }, link ? h('a', { href: link, target: '_blank', rel: 'noopener noreferrer' }, T('Angebote ↗')) : null, h('button', { type: 'button', onclick: () => aendere((x) => { x.plaetze[id].da = true; }) }, T('Hab ich jetzt'))));
  })), k.summe ? h('div', { class: 'summe' }, h('span', {}, T('Zusammen ungefähr')), h('strong', { class: 'hauptpreis' }, geld(k.summe, lage))) : null,
  k.ohnePreis && k.summe ? h('p', { class: 'leise klein' }, T('Sachen ohne üblichen Preis sind nicht mitgerechnet.')) : null);
}

export async function zeichnePlaner(neueLage) {
  lage = neueLage;
  const ziel = $('inhalt');
  if (!daten) {
    ziel.replaceChildren(h('p', { class: 'leer' }, T('Planer wird geladen …')));
    try { const [d, w] = await Promise.all([holeKlassen(), holeWissen()]); basen = w.basen; daten = d; } catch (e) { ziel.replaceChildren(h('p', { class: 'warnung' }, T`Spieldaten nicht geladen: ${e.message}`), h('button', { class: 'drehen', onclick: zeichneNeu }, T('Nochmal versuchen'))); return; }
    if (!lage.istOffen('planer')) return;
    frischeAuf();
  }
  const stand = ui.import;
  if (stand) {
    ziel.replaceChildren(h('section', { class: 'seite' }, importteil(stand, { programm, offen: () => ui.import === stand, fertig: nimmGespeicherten, daten, basen, lage, neu: zeichneNeu, zu: () => { ui.import = null; zeichneNeu(); }, fruehere: (b) => bekannterCharakter(liste, b), nimm: (art) => uebernimmBuild(stand.build, art) })));
    return;
  }
  const holen = () => { oeffneImport(); zeichneNeu(); };
  const c = aktiverCharakter();
  const anlegen = () => nacheinander(async () => { const x = neu({ name: liste.length ? T`Charakter ${liste.length + 1}` : T('Mein Charakter') }); if (await sichere(x)) { aktiviere(x); zeichneNeu(); } });
  if (!c) {
    ziel.replaceChildren(h('div', { class: 'leerbild' }, h('h2', {}, T('Plane deinen Charakter')), h('p', {}, T('Der Planer ist ein Einkaufszettel für deinen Charakter: Du suchst aus, was du tragen willst. Die App zeigt, was noch fehlt, was es ungefähr kostet und wo es Angebote gibt.')), h('button', { type: 'button', class: 'haupt', onclick: anlegen }, T('Charakter anlegen')), h('div', {}, h('button', { type: 'button', class: 'drehen', onclick: holen }, T('Aus Path of Building holen')))));
    return;
  }
  const scroll = ziel.scrollTop;
  const klasse = daten.klassen.find((k) => k.id === c.klasse) ?? null;
  const k = kosten(c, lage.uniques);
  const warn = hinweise(c, klasse, lage.uniques, alleFertigkeiten(), (x) => namen(x, lage.sprache)[0]);
  const extra = PLAETZE.slice(EXTRA);
  const extraBelegt = extra.filter(([id]) => c.plaetze[id]).length;
  const extraVorschlag = extra.some(([id]) => ui.vorschlaege[id]);
  ziel.replaceChildren(h('section', { class: 'seite' },
    h('div', { class: 'reiter', role: 'group', 'aria-label': T('Charaktere') }, liste.map((x) => h('button', { type: 'button', class: x.id === c.id ? 'an' : null, 'aria-pressed': String(x.id === c.id), onclick: () => nacheinander(() => { aktiviere(liste.find((y) => y.id === x.id)); zeichneNeu(); }) }, x.name)), h('button', { type: 'button', onclick: anlegen }, T('+ Neu')), h('button', { type: 'button', onclick: holen }, T('Aus Path of Building holen'))),
    h('nav', { class: 'sprungleiste', 'aria-label': T('Schritte') }, [[1, T('Dein Charakter'), klasse ? [namen(klasse, lage.sprache)[0], c.level ? `Level ${c.level}` : null].filter(Boolean).join(', ') : T('Klasse fehlt noch')], [2, T('Ausrüstung'), T`${PLAETZE.slice(0, EXTRA).filter(([p]) => c.plaetze[p]).length} von ${EXTRA} gewählt`], [3, T('Einkaufsliste'), T`${PLAETZE.filter(([p]) => c.plaetze[p] && !c.plaetze[p].da).length} offen`, k.summe ? [' · ', geld(k.summe, lage)] : null]].map(([nr, titel, stand, summe]) =>
      h('button', { type: 'button', onclick: () => $(`schritt-${nr}`).scrollIntoView({ behavior: 'smooth' }) }, h('span', { class: 'nummer', 'aria-hidden': 'true' }, nr), h('span', {}, h('strong', {}, titel), h('span', { class: 'leise klein' }, stand, summe))))),
    schritt(1, T('Dein Charakter'), klasse ? T('Damit die App weiß, was du tragen kannst.') : T('Wähl zuerst deine Klasse, dann weiß die App, was du tragen kannst.'), kopf(c), werteteil(c), ...fertigkeitenteil(c, klasse).filter(Boolean)),
    schritt(2, T('Was willst du tragen?'), T('Klick bei einem Platz auf „Aussuchen“ und nimm in der Suche mit „+ Plan“, was dir gefällt. Was du schon trägst, hakst du mit „hab ich“ ab.'),
      warn.length ? h('ul', { class: 'kasten warnliste' }, warn.map((x) => h('li', {}, x))) : null,
      vorschlagsteil(c, klasse), h('div', { class: 'puppe' }, PLAETZE.slice(0, EXTRA).map((p) => karte(p, c, klasse))),
      h('details', { class: 'mehrplaetze', open: ui.extra || extraVorschlag, ontoggle: (e) => { ui.extra = e.target.open; } }, h('summary', {}, T`Fläschchen, Phiolen und Juwelen${extraBelegt ? T` (${extraBelegt} geplant)` : ''}`), h('div', { class: 'plaetze' }, extra.map((p) => karte(p, c, klasse))))),
    schritt(3, T('Was du noch kaufen musst'), T('Dein Einkaufszettel. Die Preise sind die üblichen, einzelne Angebote können abweichen.'), einkaufsliste(c, k)),
    h('details', { class: 'mehrplaetze', open: ui.notiz || Boolean(c.notiz), ontoggle: (e) => { ui.notiz = e.target.open; } }, h('summary', {}, T('Notiz')), h('textarea', { rows: '4', maxlength: '3000', 'aria-label': T('Notiz'), placeholder: T('Zum Beispiel ein Link zu einem Guide'), onchange: (e) => aendere((x) => { x.notiz = e.target.value; }) }, c.notiz)),
    h('div', { class: 'absenden' }, h('button', { type: 'button', class: 'drehen', onclick: () => nacheinander(async () => { const a = aktiverCharakter(); const x = { ...structuredClone(a), id: crypto.randomUUID(), name: T`${a.name.slice(0, 32)} Kopie` }; if (await sichere(x)) { aktiviere(x); zeichneNeu(); } }) }, T('Charakter kopieren')),
      h('button', { type: 'button', class: 'leiser', onclick: () => nacheinander(async () => { if (!confirm(T`„${aktiverCharakter().name}“ wirklich löschen?`)) return; try { liste = await api(`/api/charaktere?${new URLSearchParams({ id: c.id })}`, { method: 'DELETE' }); aktiviere(liste[0]); melde(); } catch (e) { melde(e.message); } zeichneNeu(); }) }, T('Charakter löschen')))));
  ziel.scrollTop = scroll;
}
