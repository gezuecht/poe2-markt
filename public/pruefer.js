// Item-Prüfer: kopierten Gegenstand einfügen, Werte einschätzen, ähnliche Angebote suchen.
import { holeStatIndex, holeWissen } from './daten.js';
import { $, h, melde, toast } from './dom.js';
import { namen, umgerechnet, zahl } from './format.js';
import { gegenPlan, guete, liesItem, liesWare, maskeZuItem, moeglich } from './item.js';
import { bild, geld } from './karten.js';
import { PLAETZE, maskeFuerUnique, platzFuer, platzName } from './plan.js';
import { SELTENHEITEN, WERTE, klassenZu, suchlink, wertebereich } from './suche.js';
import { starteSuche } from './suchmaske.js';
import { T } from './sprache.js';

const p = { text: '', item: null, fehler: '', gewaehlt: [], anteil: 0.9, gleicheBasis: false, werte: [], wissen: null };
let lage = null;
const zeichneNeu = () => zeichnePruefer(lage);
const HERKUNFT = { implicit: T('Grundeigenschaft'), augment: 'Rune', enchant: T('Verstärkung') };

/** Sieht ein eingefügter Text nach einem Gegenstand aus? */
export const istItemtext = (t) => /^\s*(Item Class|Gegenstandsklasse|Rarity|Seltenheit): /.test(t);

export async function pruefeText(text) {
  if (text === p.text && p.item) return; // dasselbe Item nochmal: die Auswahl bleibt, wie sie ist
  Object.assign(p, { text, item: null, fehler: '' });
  if (!text.trim()) return;
  try {
    const [wissen, index] = await Promise.all([holeWissen(), holeStatIndex()]);
    p.wissen = wissen;
    p.item = liesItem(text, { ...wissen, index });
    p.gewaehlt = p.item.eigenschaften.flatMap((e, i) => (e.art === 'explicit' ? [i] : []));
    p.werte = p.item.werte.dps ? ['dps'] : [];
    p.gleicheBasis = false;
  } catch (e) { p.fehler = e.message; }
}

const uniqueVon = (item) => {
  if (item.seltenheit !== 'unique' || !item.name) return null;
  const klein = item.name.toLowerCase();
  const l = lage.uniques.filter((u) => [u.name, u.de].some((n) => n?.toLowerCase() === klein) && u.verderbt === item.verderbt);
  return l.sort((a, b) => Number(b.basis === item.basis?.name) - Number(a.basis === item.basis?.name) || a.preis - b.preis)[0]
    ?? lage.uniques.find((u) => [u.name, u.de].some((n) => n?.toLowerCase() === klein)) ?? null;
};

/** Balken mit Einordnung; nur, wenn die Spieldaten einen eindeutigen Bereich nennen. */
function einordnung(e, bereich, doppelt) {
  if (!bereich || e.wert === null) return null;
  const { von, bis, hoechstens } = bereich;
  const text = T`möglich: ${zahl(von)} bis ${zahl(bis)}${hoechstens > bis ? T`, auf höherer Gegenstandsstufe bis ${zahl(hoechstens)}` : ''}`;
  if (doppelt) return h('div', { class: 'leise klein' }, T`${text} (steht zweimal auf dem Item, deshalb keine Note)`);
  const g = guete(e.wert, von, bis);
  const wort = e.wert > bis ? T('über dem üblichen Höchstwert') : g >= 85 ? T('sehr gut') : g >= 60 ? T('gut') : g >= 30 ? T('mittel') : T('schwach');
  return h('div', { class: 'einordnung' }, h('span', { class: 'balken', 'aria-hidden': 'true' }, h('span', { class: g >= 60 ? 'gut' : g >= 30 ? 'mittel' : 'schwach', style: `width:${Math.max(4, g)}%` })), h('span', { class: 'klein' }, h('strong', {}, wort), h('span', { class: 'leise' }, ` · ${text}`)));
}

function eigenschaftsliste(item, unique) {
  const satz = item.basis?.satz !== null && item.basis?.satz !== undefined ? p.wissen.saetze[item.basis.satz] : null;
  const uniqueMods = unique ? [...unique.mods.implizit, ...unique.mods.explizit] : [];
  return h('ul', { class: 'pruefliste' }, item.eigenschaften.map((e, i) => {
    let bereich = null;
    if (unique) {
      const b = uniqueMods.map((m) => wertebereich(m.text, e.stat.en)).find((x) => x?.length && x[0] !== x[1]);
      if (b) bereich = { von: b[0], bis: b[1], hoechstens: b[1] };
    } else if (e.art === 'explicit') bereich = moeglich(e.stat, satz, p.wissen.gruppen, item.werte.stufe ?? Infinity);
    const doppelt = item.eigenschaften.some((x, n) => n !== i && x.art === 'explicit' && e.art === 'explicit' && x.stat === e.stat);
    return h('li', {}, h('label', {}, h('input', { type: 'checkbox', checked: p.gewaehlt.includes(i), onchange: (ev) => { p.gewaehlt = ev.target.checked ? [...p.gewaehlt, i] : p.gewaehlt.filter((n) => n !== i); zeichneNeu(); } }),
      h('span', {}, h('span', { class: `modtext ${e.art}` }, e.text), HERKUNFT[e.art] ? h('span', { class: 'leise klein' }, ` (${HERKUNFT[e.art]})`) : null)), einordnung(e, bereich, doppelt && !unique));
  }), item.unbekannt.map((t) => h('li', { class: 'leise' }, h('span', { class: 'modtext' }, t), h('div', { class: 'klein' }, T('Dafür hat die App keinen Suchfilter, die Suche lässt es weg.')))),
    item.verdeckt ? h('li', { class: 'leise' }, T`Noch nicht enthüllt: ${item.verdeckt} entweihte Eigenschaft(en). Was es wird, zeigt sich erst im Spiel.`) : null);
}

/** Der geplante Platz, den dieser Gegenstand erfüllt, sonst der erste freie passende. */
function zielplatz(item, unique) {
  const plaetze = lage.aktiverCharakter()?.plaetze ?? {};
  const erfuellt = PLAETZE.find(([id, , arten]) => {
    const w = plaetze[id];
    if (!w || w.da || !arten.some((a) => klassenZu(a).includes(item.klasse))) return false;
    if (w.maske.gegenstand?.name) return w.maske.gegenstand.name === unique?.name;
    return w.maske.stats.length > 0 && gegenPlan(item, w.maske).every((x) => x.gut);
  });
  return erfuellt?.[0] ?? platzFuer(item.klasse, plaetze);
}

function planvergleich(item) {
  const platz = platzFuer(item.klasse, {});
  const c = lage.aktiverCharakter();
  if (!platz || !c) return null;
  const plaetze = platz === 'ring1' ? ['ring1', 'ring2'] : [platz];
  const teile = plaetze.filter((id) => c.plaetze[id]?.maske.stats.length).map((id) => {
    const { da, maske } = c.plaetze[id];
    const l = gegenPlan(item, maske);
    if (da) {
      return h('div', {}, h('strong', {}, T`${platzName(id)}: bei ${l.filter((x) => x.gut).length} von ${l.length} Eigenschaften mindestens so gut wie deins`),
        h('ul', { class: 'mods' }, l.map((x) => h('li', { class: x.gut ? 'gesucht' : 'implizit' }, `${x.gut ? '✔' : '✘'} ${x.text}${x.min !== null ? T`, deins hat ${zahl(x.min)}` : ''}${typeof x.ist === 'number' ? T`, dieses ${zahl(x.ist)}` : x.ist === undefined ? T(', fehlt hier') : ''}`))));
    }
    return h('div', {}, h('strong', {}, T`${platzName(id)}: ${l.filter((x) => x.gut).length} von ${l.length} Wünschen erfüllt`),
      h('ul', { class: 'mods' }, l.map((x) => h('li', { class: x.gut ? 'gesucht' : 'implizit' }, `${x.gut ? '✔' : '✘'} ${x.text}${x.min !== null ? T`, gewünscht ab ${zahl(x.min)}` : ''}${typeof x.ist === 'number' ? T`, hat ${zahl(x.ist)}` : x.ist === undefined ? T(', fehlt') : ''}`))));
  });
  return teile.length ? h('div', { class: 'kasten' }, h('h3', {}, plaetze.some((id) => c.plaetze[id]?.da) ? T`Vergleich mit „${c.name}“` : T`Passt es zum Plan „${c.name}“?`), teile) : null;
}

function ergebnis(item) {
  const unique = uniqueVon(item);
  const maske = maskeZuItem(item, { gewaehlt: p.gewaehlt, anteil: p.anteil, gleicheBasis: p.gleicheBasis, unique, werte: p.werte });
  const werte = WERTE.filter(([id]) => item.werte[id] && !['stufe', 'bedarf'].includes(id));
  const basisname = item.basis ? namen(item.basis, lage.sprache)[0] : item.typzeile;
  const platz = zielplatz(item, unique);
  let link = null;
  let linkfehler = '';
  try { link = suchlink(lage.liga, maske); } catch (e) { linkfehler = e.message; }
  return [h('div', { class: 'pruefkopf' }, bild(unique?.bild ?? item.basis?.bild, basisname, 'kartenbild'),
    h('div', {}, h('h2', { class: `selten-${item.seltenheit}` }, item.name ?? item.typzeile), h('div', {}, [basisname, SELTENHEITEN.find(([id]) => id === item.seltenheit)[1], item.level ? T`ab Level ${item.level}` : null, item.werte.stufe ? T`Gegenstandsstufe ${item.werte.stufe}` : null, item.verderbt ? T('verderbt') : null].filter(Boolean).join(' · ')),
      item.nichtErkannt ? h('p', { class: 'warnung' }, T('Noch nicht identifiziert. Erst im Spiel identifizieren, dann nochmal kopieren.')) : null)),
  unique ? h('div', { class: 'kasten' }, h('span', { class: 'leise klein' }, T('üblicher Preis dieses Uniques')), h('div', { class: 'hauptpreis' }, geld(unique.preis, lage)), unique.angebote < 10 ? h('p', { class: 'warnung klein' }, T('Wenige Angebote, der Preis ist unsicher.')) : null, unique.verderbt !== item.verderbt ? h('p', { class: 'warnung klein' }, T('Der Preis gilt für eine andere Fassung (verderbt oder nicht verderbt).')) : null, h('p', { class: 'leise klein' }, T('Gute Werte innerhalb der möglichen Spanne können mehr bringen, schlechte weniger.')))
    : item.seltenheit === 'unique' ? h('p', { class: 'warnung' }, T('Für dieses Unique steht gerade kein Preis in der Liste.')) : null,
  planvergleich(item),
  werte.length ? h('div', { class: 'werteliste' }, werte.map(([id, name]) => h('label', { class: 'haken' }, h('input', { type: 'checkbox', checked: p.werte.includes(id), onchange: (e) => { p.werte = e.target.checked ? [...p.werte, id] : p.werte.filter((x) => x !== id); zeichneNeu(); } }), h('span', {}, `${name}: `, h('strong', {}, zahl(item.werte[id])))))) : null,
  item.eigenschaften.length || item.unbekannt.length || item.verdeckt ? [h('h3', { class: 'gruppentitel' }, T('Eigenschaften')), eigenschaftsliste(item, unique)] : null,
  item.eigenschaften.length && !unique ? h('p', { class: 'leise klein' }, T('Die Note vergleicht mit dem, was dieser Grundgegenstand auf seiner Gegenstandsstufe haben kann. Kombinierte Eigenschaften fallen naturgemäß niedriger aus. Sie sagt nichts über den Preis.')) : null,
  h('div', { class: 'kasten' }, h('h3', {}, unique ? T('Gleiche Angebote suchen') : T('Was kostet so etwas? Ähnliche Angebote suchen')),
    h('p', { class: 'leise klein' }, T('Gesucht wird nach allem, was angehakt ist. Weniger Haken ergeben mehr Treffer.')),
    h('div', { class: 'reiter unter', role: 'group', 'aria-label': T('Genauigkeit') }, [[1, T('mindestens gleich gut')], [0.9, T('ab 90 % der Werte')], [0.75, T('ab 75 %')], [0.5, T('ab 50 %')]].map(([w, t]) => h('button', { type: 'button', class: p.anteil === w ? 'an' : null, 'aria-pressed': String(p.anteil === w), onclick: () => { p.anteil = w; zeichneNeu(); } }, t))),
    !unique && item.basis ? h('label', { class: 'haken' }, h('input', { type: 'checkbox', checked: p.gleicheBasis, onchange: (e) => { p.gleicheBasis = e.target.checked; zeichneNeu(); } }), T`Nur „${basisname}“`) : null,
    h('div', { class: 'absenden' }, link ? h('a', { class: 'haupt', href: link, target: '_blank', rel: 'noopener noreferrer' }, T('Ähnliche Angebote ↗')) : h('p', { class: 'warnung' }, linkfehler),
      h('button', { type: 'button', class: 'drehen', onclick: () => starteSuche(maske, null, true) }, T('In der Suche anpassen')),
      platz ? h('button', { type: 'button', class: 'drehen', onclick: () => lage.lege(platz, unique ? maskeFuerUnique(unique) : maskeZuItem(item, { gewaehlt: item.eigenschaften.flatMap((e, i) => (e.art === 'explicit' ? [i] : [])), anteil: 1, gleicheBasis: true, werte: item.werte.dps ? ['dps'] : [] }), true) }, T('Als vorhanden in den Planer')) : null)),
  ].flat().filter(Boolean);
}

/** Alles mit festem Preis: der Preis und bei einem Stapel, was er zusammen wert ist. */
function warenpreis({ ware, anzahl }) {
  // Eine Chaossphäre kostet nicht „1 Chaossphäre“: Währung steht immer in einer anderen Währung.
  const preis = (wert, stapel) => {
    const e = umgerechnet(wert, lage.einheit, lage.kurse).einheit;
    return geld(wert, lage, ware.key !== `Currency:${e}` ? { stapel } : { stapel, ganze: true, einheit: e === 'exalted' ? 'chaos' : 'exalted' });
  };
  return [h('div', { class: 'pruefkopf' }, bild(ware.bild, namen(ware)[0], 'kartenbild'), h('div', {}, h('h2', {}, namen(ware)[0]), anzahl > 1 ? h('div', { class: 'leise' }, T`${zahl(anzahl)} Stück`) : null)),
    h('div', { class: 'kasten' }, h('span', { class: 'leise klein' }, anzahl > 1 ? T('üblicher Preis für ein Stück') : T('üblicher Preis')), h('div', { class: 'hauptpreis' }, preis(ware.preis, true)),
      anzahl > 1 ? [h('span', { class: 'leise klein' }, T('dein Stapel zusammen')), h('div', { class: 'hauptpreis' }, preis(ware.preis * anzahl))] : null)];
}

export function zeichnePruefer(neueLage) {
  lage = neueLage;
  const feld = h('textarea', { rows: '7', spellcheck: 'false', 'aria-label': T('Kopierter Gegenstand'), placeholder: T('Gegenstandsklasse: Ringe\nSeltenheit: Selten\n…'), oninput: async (e) => { await pruefeText(e.target.value); if (lage.istOffen('pruefer')) zeichneErgebnis(); } });
  feld.value = p.text;
  const ausAblage = async () => {
    let t = '';
    try { t = await navigator.clipboard.readText(); } catch { melde(T('Der Browser gibt die Zwischenablage nicht frei. Klick in das Feld und drück Strg+V.')); return; }
    melde();
    if (!t.trim()) { toast(T('Die Zwischenablage ist leer.')); return; }
    await pruefeText(t);
    zeichneNeu();
  };
  const scroll = $('inhalt').scrollTop;
  $('inhalt').replaceChildren(h('section', { class: 'seite pruefseite' },
    h('div', { class: 'einfuegen' }, h('h2', {}, T('Item prüfen')), h('ol', { class: 'schritte' }, h('li', {}, T('Im Spiel mit der Maus auf das Item zeigen.')), h('li', {}, h('kbd', {}, T('Strg')), ' + ', h('kbd', {}, 'C'), T(' drücken.')), lage.taste ? h('li', {}, h('kbd', {}, lage.taste), T(' drücken, dann steht es hier.')) : h('li', {}, T('Hier in der App '), h('kbd', {}, T('Strg')), ' + ', h('kbd', {}, 'V'), T(' drücken, egal wo.'))),
      lage.kombi ? h('p', { class: 'leise' }, T('Mit dem Gamepad: Item auswählen, dann '), h('kbd', {}, lage.kombi), T(' drücken. Das Kopieren übernimmt die App.')) : null,
      feld, h('div', { class: 'absenden' }, h('button', { type: 'button', class: 'haupt', onclick: ausAblage }, T('Aus Zwischenablage einfügen')), h('button', { type: 'button', class: 'leiser', onclick: () => { Object.assign(p, { text: '', item: null, fehler: '' }); zeichneNeu(); } }, T('Leeren'))),
      h('p', { class: 'leise klein' }, T('Deutsche und englische Items gehen beide. Der Text bleibt auf deinem PC, erst der Knopf „Ähnliche Angebote“ öffnet die Handelsseite.'))),
    h('div', { id: 'pruefergebnis', 'aria-live': 'polite' })));
  zeichneErgebnis();
  $('inhalt').scrollTop = scroll;
}

export function zeichneErgebnis() {
  const ware = p.text && liesWare(p.text, lage.items.filter((i) => i.art === 'boerse'));
  $('pruefergebnis')?.replaceChildren(...(ware ? warenpreis(ware) : p.fehler ? [h('p', { class: 'warnung' }, p.fehler)] : p.item ? ergebnis(p.item)
    : [h('div', { class: 'leerbild' }, h('h2', {}, T('Was ist mein Fund wert?')), h('p', {}, T('Bei Uniques, Währung, Runen und Gemmen siehst du den üblichen Preis, bei anderer Ausrüstung, wie gut die Werte sind. Ähnliche Angebote findest du mit einem Klick.')))]));
}
