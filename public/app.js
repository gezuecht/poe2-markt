import { EINHEITEN, erreicht, handelslink, namen, passt, prozent, suchtext, uhrzeit, umgerechnet, zahl, zusatzText } from './format.js';
import { $, api, beiBenutzung, h, liesZahl, melde, nachKlick, speicher, oeffneAngebote } from './dom.js';
import { bild as bildAus, geld, modText, waehrungsbild, waehrungsname, waehrungswahl } from './karten.js';
import { HANDELSSEITEN, setzeHandelsnamen } from './handel.js';
import { KOMBI, richteGamepadEin, zeigeKombi } from './gamepad.js';
import { zeichneKlasse } from './klasse.js';
import { zeichneLootfilter } from './lootfilter.js';
import { zeichneNachschlagen } from './nachschlagen.js';
import { aktiverCharakter, charakterFuer, frischeAuf, ladeCharaktere, lege, oeffneImport, planeFertigkeit, planeUnique, pobFehlt, schalteFertigkeit, schalteHelfer, zeichnePlaner } from './planer.js';
import { istBuild } from './pob.js';
import { istItemtext, pruefeText, zeichnePruefer, zeichneErgebnis } from './pruefer.js';
import { ladeSuchen, zeichneSuchmaske } from './suchmaske.js';
import { GEBIET, SPRACHE, T, komma } from './sprache.js';

const z = {
  ansicht: 'suche', liga: null, einheit: speicher('einheit') || 'auto', sprache: SPRACHE, kategorien: [], katalog: null, nachKey: new Map(),
  merkliste: [], art: 'boerse', suche: '', sortierung: { feld: 'preis', ab: true }, anzahl: 100,
  detail: null, status: null, tausch: { von: null, nach: null, menge: 1 },
};

const titel = (i) => { const [n] = namen(i, z.sprache); return i.zusatz ? `${n} (${zusatzText(i)})` : n; };
const nebenzeile = (i) => [namen(i, z.sprache)[1], i.basis && (z.sprache === 'de' ? i.basisDe ?? i.basis : i.basis), kategorieName(i.kategorie)].filter(Boolean).join(' · ');
const kategorieName = (id) => T(z.kategorien.find((k) => k.id === id)?.name ?? id);
const preis = (i) => geld(i.preis, lage, { stapel: i.art === 'boerse' });
const gemerkt = (key) => z.merkliste.find((m) => m.key === key && m.liga === z.liga);
const bild = (i, klasse = 'icon') => bildAus(i.bild, i.name, klasse);

// ---------- Markt ----------
function gefiltert() {
  let l = z.katalog.items;
  if (z.suche.trim()) l = l.filter((i) => passt(i.such, z.suche)); // Suche geht immer über alles
  else l = l.filter((i) => i.art === z.art);
  const { feld, ab } = z.sortierung;
  const wert = { name: (i) => namen(i, z.sprache)[0], preis: (i) => i.preis }[feld];
  const r = ab ? -1 : 1;
  return [...l].sort((a, b) => (feld === 'name' ? r * wert(a).localeCompare(wert(b)) : r * (wert(a) - wert(b))));
}

const unsicher = (i) => (i.art === 'item' && i.angebote < 10 ? h('span', { class: 'warnung klein', title: T('Weniger als 10 Angebote, der Preis ist unsicher') }, ' ⚠') : null);

function stern(i) {
  const da = gemerkt(i.key);
  return h('button', {
    class: `stern${da ? ' an' : ''}`, title: da ? T('Von der Merkliste nehmen') : T('Auf die Merkliste'), 'aria-label': `${titel(i)}: ${da ? T('nicht mehr merken') : T('merken')}`,
    onclick: async (e) => {
      e.stopPropagation();
      if (da) await merkeWeg(i.key); else await merke({ key: i.key, liga: z.liga, name: titel(i), ziel: null });
    },
  }, da ? '★' : '☆');
}

function zeile(i) {
  return h('tr', { class: z.detail?.item.key === i.key ? 'aktiv' : null, onclick: () => oeffne(i.key) },
    h('td', { class: 'schmal' }, bild(i)),
    h('td', {}, h('button', { class: 'name' }, titel(i)),
      h('div', { class: 'leise klein' }, nebenzeile(i))),
    h('td', { class: 'zahl stark' }, preis(i), unsicher(i)),
    h('td', { class: 'schmal' }, stern(i)));
}

function zeichneListe() {
  const ziel = $('liste');
  if (!ziel) return;
  const l = gefiltert();
  const kopf = (feld, text, klasse) => h('th', { class: klasse, 'aria-sort': z.sortierung.feld === feld ? (z.sortierung.ab ? 'descending' : 'ascending') : null },
    h('button', { onclick: () => { z.sortierung = { feld, ab: z.sortierung.feld === feld ? !z.sortierung.ab : feld !== 'name' }; zeichneListe(); } },
      `${text}${z.sortierung.feld === feld ? (z.sortierung.ab ? ' ↓' : ' ↑') : ''}`));
  ziel.replaceChildren(
    h('p', { class: 'leise klein' }, z.suche.trim() ? T`${l.length} Treffer` : T`${l.length} Einträge`),
    l.length ? h('table', {}, h('thead', {}, h('tr', {}, h('th'), kopf('name', 'Item'), kopf('preis', T('Preis'), 'zahl'), h('th'))),
      h('tbody', {}, l.slice(0, z.anzahl).map(zeile)))
      : h('p', { class: 'leer' }, z.suche.trim() ? T('Nichts gefunden. Die Suche kennt deutsche und englische Namen.') : T('Dafür gibt es in dieser Liga gerade keine Preise.')),
    l.length > z.anzahl ? h('button', { class: 'mehr', onclick: () => { z.anzahl += 200; zeichneListe(); } }, T`Weitere anzeigen (${l.length - z.anzahl})`) : '');
}

function zeichneMarkt() {
  const knopf = (art, text) => h('button', { class: z.art === art && !z.suche.trim() ? 'an' : null, onclick: () => { z.art = art; z.suche = ''; z.anzahl = 100; zeichne(); } }, text);
  $('inhalt').replaceChildren(h('section', {},
    h('div', { class: 'marktkopf' },
      h('input', { type: 'search', id: 'suche', placeholder: T('Name eingeben, deutsch oder englisch …'), 'aria-label': T('Preise durchsuchen'), value: z.suche,
        oninput: (e) => { z.suche = e.target.value; z.anzahl = 100; document.querySelectorAll('.marktkopf .an').forEach((b) => b.classList.remove('an')); zeichneListe(); } }),
      h('div', { class: 'gruppe' }, knopf('boerse', T('Währung & Material')), knopf('item', 'Uniques'))),
    h('div', { id: 'liste' })));
  zeichneListe();
}

// ---------- Detail ----------
function oeffne(key) {
  const i = z.nachKey.get(key);
  if (!i) return;
  z.detail = { item: i };
  zeichneDetail(); zeichneListe();
  $('detail').scrollTop = 0;
}

function wunschpreis(i) {
  const m = gemerkt(i.key);
  const vor = umgerechnet(i.preis, z.einheit, z.katalog.kurse);
  const feld = h('input', { type: 'text', inputmode: 'decimal', name: 'ziel', placeholder: T`z. B. ${zahl(vor.wert)}`, value: m?.ziel ? komma(m.ziel) : '', 'aria-label': T('Wunschpreis') });
  const wahl = (name, werte, an, label) => h('select', { name, 'aria-label': label }, Object.entries(werte).map(([k, v]) => h('option', { value: k, selected: k === an }, v)));
  const richtung = wahl('richtung', { unter: T('höchstens'), ueber: T('mindestens') }, m?.richtung ?? 'unter', T('Richtung'));
  let waehrung = m?.ziel ? m.waehrung : vor.einheit;
  const waehrungsfeld = h('div', {});
  const zeigeWaehrung = () => waehrungsfeld.replaceChildren(waehrungswahl(lage, waehrung, (w) => { waehrung = w; zeigeWaehrung(); }));
  zeigeWaehrung();
  return h('form', { class: 'wunsch', onsubmit: async (e) => {
    e.preventDefault();
    const text = feld.value.trim();
    const wert = text ? liesZahl(text) : null;
    if (text && !(wert > 0)) { melde(T('Bitte einen Preis größer als 0 eingeben, zum Beispiel 2,5.')); return; }
    await merke({ key: i.key, liga: z.liga, name: titel(i), ziel: wert, richtung: richtung.value, waehrung });
  } }, h('span', {}, T('Wunschpreis')), richtung, feld, waehrungsfeld, h('button', {}, m ? T('Speichern') : T('Merken')));
}

function eigenschaften(m) {
  if (!m || !(m.implizit.length || m.explizit.length)) return null;
  return h('div', {}, h('h3', {}, T('Eigenschaften')), h('ul', { class: 'mods' }, m.implizit.map((x) => h('li', { class: 'implizit' }, modText(x, z.sprache))),
    m.explizit.map((x) => h('li', {}, modText(x, z.sprache), x.optional ? h('span', { class: 'leise' }, T(' (möglich)')) : null))));
}

function preisblock(i) {
  const k = z.katalog.kurse;
  return h('div', { class: 'preisblock' }, h('strong', { class: 'hauptpreis' }, i ? preis(i) : T('zurzeit kein Preis')),
    i ? h('span', { class: 'leise' }, Object.keys(EINHEITEN).filter((e) => i.preis * k[e] >= 1 && e !== umgerechnet(i.preis, z.einheit, k).einheit).flatMap((e, nr) => [nr ? '  ·  ' : null, geld(i.preis, lage, { einheit: e })])) : null,
    i && unsicher(i) ? h('span', { class: 'warnung klein' }, T('⚠ Weniger als 10 Angebote, der Preis ist unsicher.')) : null);
}

/** Neue Preise im offenen Detailfeld zeigen, ohne die Eingaben beim Wunschpreis anzurühren. */
function frischeDetail() {
  if (!z.detail) return;
  const i = z.nachKey.get(z.detail.item.key);
  if (i) z.detail.item = i;
  $('detail').querySelector('.preisblock')?.replaceWith(preisblock(i));
}

function zeichneDetail() {
  const feld = $('detail');
  const d = z.detail;
  feld.hidden = !d;
  document.body.classList.toggle('mit-detail', Boolean(d));
  if (!d) { feld.replaceChildren(); return; }
  const i = d.item;
  feld.replaceChildren(...[
    h('div', { class: 'detailkopf' }, bild(i, 'gross'),
      h('div', {}, h('h2', {}, titel(i)), h('div', { class: 'leise' }, nebenzeile(i))),
      h('button', { class: 'zu', 'aria-label': T('Details schließen'), onclick: () => { z.detail = null; zeichneDetail(); zeichneListe(); } }, '✕')),
    preisblock(i),
    h('div', { class: 'knoepfe' },
      i.art === 'item'
        ? h('a', { class: 'haupt', href: handelslink(z.liga, i), target: '_blank', rel: 'noopener noreferrer' }, T('Angebote ansehen ↗'))
        : h('button', { class: 'haupt', onclick: () => { const div = 'Currency:divine'; z.tausch = { von: i.key === div ? 'Currency:chaos' : div, nach: i.key, menge: z.tausch.menge }; wechsle('tausch'); } }, T('Tauschwege vergleichen'))),
    wunschpreis(i),
    eigenschaften(i.mods),
  ].filter(Boolean));
}

// ---------- Merkliste ----------
async function aendereMerkliste(pfad, optionen) {
  try { z.merkliste = await api(pfad, optionen); melde(); } catch (e) { melde(T`Merkliste nicht gespeichert: ${e.message}`); }
  zeichneTreffer();
  if (z.ansicht === 'markt') zeichneListe(); else if (z.ansicht !== 'tausch') zeichne();
  zeichneDetail();
}
const merke = (e) => aendereMerkliste('/api/merkliste', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(e) });
const merkeWeg = (key) => aendereMerkliste(`/api/merkliste?${new URLSearchParams({ liga: z.liga, key })}`, { method: 'DELETE' });

function zeichneTreffer() {
  const n = z.merkliste.filter((m) => m.liga === z.liga && erreicht(m, z.nachKey.get(m.key), z.katalog.kurse)).length;
  $('treffer').hidden = !n;
  $('treffer').textContent = n;
  $('treffer').title = T`${n} Wunschpreis(e) erreicht`;
  document.title = n ? `(${n}) PoE2-Markt` : 'PoE2-Markt';
}

function zeichneMerkliste() {
  const l = z.merkliste.filter((m) => m.liga === z.liga).map((m) => { const i = z.nachKey.get(m.key); return { m, i, da: erreicht(m, i, z.katalog.kurse) }; })
    .sort((a, b) => Number(b.da === true) - Number(a.da === true) || a.m.name.localeCompare(b.m.name));
  $('inhalt').replaceChildren(h('section', {}, h('h2', {}, T('Merkliste')),
    l.length ? h('table', {}, h('thead', {}, h('tr', {}, h('th'), h('th', {}, 'Item'), h('th', { class: 'zahl' }, T('Preis jetzt')), h('th', { class: 'zahl' }, T('Wunschpreis')), h('th', {}, T('Stand')), h('th'))),
      h('tbody', {}, l.map(({ m, i, da }) => h('tr', { class: da ? 'treffer' : null, onclick: () => i && oeffne(i.key) },
        h('td', { class: 'schmal' }, i ? bild(i) : ''),
        h('td', {}, h('button', { class: 'name' }, i ? titel(i) : m.name), h('div', { class: 'leise klein' }, i ? nebenzeile(i) : '')),
        h('td', { class: 'zahl stark' }, i ? preis(i) : '–'),
        h('td', { class: 'zahl' }, m.ziel ? h('span', { class: 'geld' }, m.richtung === 'unter' ? T('höchstens') : T('mindestens'), ` ${zahl(m.ziel)} `, waehrungsbild(m.waehrung, lage), ` ${waehrungsname(m.waehrung, lage, m.ziel)}`) : '–'),
        h('td', {}, !i ? T('zurzeit kein Preis') : da ? T('✔ erreicht') : m.ziel ? T('noch nicht') : T('nur gemerkt')),
        h('td', { class: 'schmal' }, h('button', { class: 'stern an', 'aria-label': T`${m.name} entfernen`, title: T('Entfernen'), onclick: (e) => { e.stopPropagation(); merkeWeg(m.key); } }, '★'))))))
      : h('p', { class: 'leer' }, T('Noch nichts gemerkt. Klick in der Suche oder unter „Preise“ auf den Stern oder trag bei einem Item einen Wunschpreis ein.'))));
}

// ---------- Tauschrechner ----------
function auswahl(feld, label) {
  const boerse = z.katalog.items.filter((i) => i.art === 'boerse');
  const aktuell = z.nachKey.get(z.tausch[feld]);
  const liste = h('div', { class: 'vorschlaege', hidden: true });
  const eingabe = h('input', { type: 'text', value: aktuell ? titel(aktuell) : '', 'aria-label': label, autocomplete: 'off', placeholder: T('Name eingeben …') });
  const nimm = (i) => { z.tausch[feld] = i.key; zeichneTausch(); };
  const beginnt = (i) => [i.name, i.de].some((n) => n?.toLowerCase().startsWith(eingabe.value.trim().toLowerCase()));
  const treffer = () => boerse.filter((i) => passt(i.such, eingabe.value)).sort((a, b) => beginnt(b) - beginnt(a) || b.menge - a.menge).slice(0, 8);
  const zeige = () => {
    const t = treffer();
    liste.replaceChildren(...(t.length ? t.map((i) => h('button', { type: 'button', onpointerdown: (e) => { e.preventDefault(); nimm(i); } }, bild(i), h('span', {}, titel(i), h('span', { class: 'leise klein' }, namen(i, z.sprache)[1] ? ` · ${namen(i, z.sprache)[1]}` : '')))) : [h('p', { class: 'leise' }, T('Nichts gefunden'))]));
    liste.hidden = false;
  };
  eingabe.addEventListener('focus', () => { eingabe.select(); if (!aktuell) zeige(); });
  eingabe.addEventListener('input', zeige);
  eingabe.addEventListener('blur', () => { liste.hidden = true; const i = z.nachKey.get(z.tausch[feld]); eingabe.value = i ? titel(i) : ''; });
  eingabe.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !liste.hidden) { e.preventDefault(); const t = treffer(); if (t.length) nimm(t[0]); }
    if (e.key === 'Escape') eingabe.blur();
  });
  return h('div', { class: 'auswahl' }, h('span', { class: 'leise klein' }, label), h('div', { class: 'auswahlfeld' }, aktuell ? bild(aktuell) : null, eingabe), liste);
}

function zeichneTausch() {
  z.tausch.von ??= 'Currency:divine';
  const menge = h('input', { type: 'text', inputmode: 'decimal', value: komma(z.tausch.menge), 'aria-label': T('Menge'), class: 'menge',
    onchange: (e) => { const w = liesZahl(e.target.value); if (w > 0) { z.tausch.menge = w; rechne(); } else { melde(T('Bitte eine Menge größer als 0 eingeben.')); e.target.value = komma(z.tausch.menge); } } });
  $('inhalt').replaceChildren(h('section', { class: 'tausch' }, h('h2', {}, T('Lohnt sich der Umweg?')),
    h('p', { class: 'leise' }, T`Vergleicht den direkten Tausch an der Börse mit dem Weg über ${waehrungsname('divine', lage)}, ${waehrungsname('chaos', lage)} oder ${waehrungsname('exalted', lage)}.`),
    h('div', { class: 'tauschzeile' }, h('div', { class: 'auswahl' }, h('span', { class: 'leise klein' }, T('Menge')), menge), auswahl('von', T('Ich gebe')),
      h('button', { class: 'drehen', title: T('Umdrehen'), 'aria-label': T('Richtung umdrehen'), onclick: () => { [z.tausch.von, z.tausch.nach] = [z.tausch.nach, z.tausch.von]; zeichneTausch(); } }, '⇄'), auswahl('nach', T('Ich will'))),
    h('div', { id: 'ergebnis' })));
  rechne();
}

let rechenlauf = 0;
async function rechne() {
  const ziel = $('ergebnis');
  const { von, nach, menge } = z.tausch;
  const lauf = ++rechenlauf;
  if (!von || !nach) { ziel.replaceChildren(h('p', { class: 'leer' }, T('Wähle aus, was du haben willst.'))); return; }
  let r;
  try { r = await api(`/api/tausch?${new URLSearchParams({ liga: z.liga, von, nach, menge })}`); } catch (e) { if (lauf === rechenlauf) ziel.replaceChildren(h('p', { class: 'warnung' }, e.message)); return; }
  if (lauf !== rechenlauf || !ziel.isConnected) return;
  const n = z.nachKey.get(nach);
  const weg = (w) => (w.ueber ? T`über ${waehrungsname(w.ueber, lage)}` : T('direkt'));
  const bester = r.wege.find((w) => w.ueber === r.ueber);
  const urteil = {
    'umweg-lohnt': () => T`Der Umweg ${weg(bester)} bringt rechnerisch ${prozent(bester.vorteil * 100).replace('+', '')} mehr.`,
    direkt: () => T('Direkt tauschen. Kein Umweg ist verlässlich besser.'),
    'nur-umweg': () => T`Direkt wurde zuletzt nicht gehandelt. Es geht ${weg(bester)}.`,
    'keine-daten': () => T('Dafür gab es in den letzten Stunden keinen Handel.'),
  }[r.urteil]();
  ziel.replaceChildren(
    h('p', { class: `urteil ${r.urteil === 'umweg-lohnt' ? 'gut' : ''}` }, urteil),
    r.knapp ? h('p', { class: 'warnung' }, T('⚠ Deine Menge ist größer als das, was in dem Zeitraum gehandelt wurde. Der Kurs wird so kaum zu halten sein.')) : '',
    bester && bester.ergebnis < 1 ? h('p', { class: 'warnung' }, T`⚠ Deine Menge reicht nicht für ein ganzes Stück ${titel(n)}.`) : '',
    r.wege.length ? h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, T('Weg')), h('th', { class: 'zahl' }, T`Du bekommst (${titel(n)})`), h('th', { class: 'zahl' }, T('Gegenüber direkt')), h('th', { class: 'zahl' }, T('Klar besser in')), h('th', { class: 'zahl' }, T('Spanne laut Tief/Hoch')))),
      h('tbody', {}, r.wege.map((w) => h('tr', { class: w === bester ? 'treffer' : null }, h('td', {}, weg(w), w.knapp ? h('span', { class: 'warnung' }, T(' ⚠ wenig Handel')) : null), h('td', { class: 'zahl stark' }, zahl(w.ergebnis)),
        h('td', { class: 'zahl' }, w.ueber && w.vorteil !== null ? prozent(w.vorteil * 100) : '–'), h('td', { class: 'zahl' }, w.bestand?.von ? T`${w.bestand.vorn} von ${w.bestand.von} Std.` : '–'), h('td', { class: 'zahl leise' }, T`${zahl(w.tief)} bis ${zahl(w.hoch)}`))))) : '',
    h('p', { class: 'leise klein' }, T`Grundlage: Durchschnittskurse der letzten ${r.stunden} abgeschlossenen Stunden. Empfohlen wird ein Umweg nur, wenn er in jeder dieser Stunden mindestens 3 % besser war. Goldkosten und das Aufrunden auf ganze Stück sind nicht eingerechnet, schau vor dem Tauschen auf den aktuellen Kurs im Spiel.`));
}

// ---------- Rahmen ----------
/** Alles, was Suche und Klassen-Bereich vom Rahmen brauchen; liest immer den neuesten Stand. */
const lage = {
  get liga() { return z.liga; }, get kurse() { return z.katalog.kurse; }, get items() { return z.katalog.items; }, get uniques() { return z.uniques; },
  get einheit() { return z.einheit; }, get sprache() { return z.sprache; }, get merkliste() { return z.merkliste; }, get taste() { return z.taste; }, get kombi() { return z.kombi; }, stern, wechsle, aktiverCharakter, lege, planeUnique, planeFertigkeit, charakterFuer, schalteFertigkeit, schalteHelfer, istOffen: (a) => z.ansicht === a,
};
const ERKLAERUNG = {
  suche: T('Sag, was du suchst. Passende Uniques mit Preis erscheinen sofort, alles andere findest du über „Angebote suchen“.'),
  klasse: T('Bau deinen Charakter nach: Skills aussuchen, Gemmen einsetzen, passende Ausrüstung finden.'),
  planer: T('Dein Einkaufszettel: was du tragen willst, was noch fehlt und was es kostet.'),
  pruefer: T('Was ist dein Fund wert? Im Spiel kopieren, hier ansehen.'),
  loot: T('Im Spiel liegt viel Schrott am Boden. Der Lootfilter macht Wertvolles groß und bunt und lässt Schrott verschwinden.'),
  nachschlagen: T('Was macht das? Fertigkeiten, Gemmen, Runen, Währung und Begriffe aus dem Spiel.'),
  markt: T('Übliche Preise von Währung, Material und Uniques. Ein Klick zeigt die Einzelheiten.'),
  merkliste: T('Was du dir gemerkt hast. Wird dein Wunschpreis erreicht, siehst du das oben im Menü.'),
  tausch: T('Bekommst du mehr, wenn du über eine andere Währung tauschst?'),
};
function zeichne() {
  $('erklaerung').textContent = ERKLAERUNG[z.ansicht];
  $('liganame').textContent = $('liga').selectedOptions[0]?.textContent ?? T('Einstellungen');
  document.querySelectorAll('#reiter button').forEach((b) => { const an = b.dataset.ansicht === z.ansicht; b.classList.toggle('an', an); b.setAttribute('aria-current', an ? 'page' : 'false'); });
  ({ suche: () => zeichneSuchmaske(lage), klasse: () => zeichneKlasse(lage), planer: () => zeichnePlaner(lage), pruefer: () => zeichnePruefer(lage), loot: () => zeichneLootfilter(lage), nachschlagen: () => zeichneNachschlagen(lage), markt: zeichneMarkt, merkliste: zeichneMerkliste, tausch: zeichneTausch })[z.ansicht]();
}
const wege = []; // woher man kam, für „Zurück“ am Gamepad
function wechsle(a, merken = true) { if (merken && a !== z.ansicht) wege.push(z.ansicht); z.ansicht = a; if (a !== 'markt' && a !== 'merkliste') z.detail = null; zeichne(); $('inhalt').scrollTop = 0; zeichneDetail(); $('inhalt').classList.remove('auftritt'); void $('inhalt').offsetWidth; $('inhalt').classList.add('auftritt'); }

/** Heute reicht die Uhrzeit, sonst mit Datum. */
const zeitpunkt = (ms) => (new Date(ms).toDateString() === new Date().toDateString() ? '' : `${new Date(ms).toLocaleDateString(GEBIET, { day: 'numeric', month: 'long' })}, `) + uhrzeit(ms);

/** Gibt es auf der Projektseite eine neuere Version? Weggeklickt bleibt der Hinweis weg, bis noch eine kommt. */
async function zeigeVersion() {
  const v = await api('/api/version').catch(() => null);
  if (!v) return;
  $('version').textContent = `Version ${v.version}`;
  const feld = $('neueversion');
  feld.hidden = !v.neu || speicher('versionweg') === v.neu;
  if (!feld.hidden) feld.replaceChildren(h('span', {}, T`Version ${v.neu} ist da. Herunterladen, diese App schließen, dann den Installer starten. Deine Daten bleiben erhalten.`),
    h('a', { href: v.laden, target: '_blank', rel: 'noreferrer', class: 'haupt' }, T('Herunterladen')),
    h('button', { type: 'button', class: 'leiser', onclick: () => { speicher('versionweg', v.neu); feld.hidden = true; } }, T('Später')));
}

async function zeigeStand() {
  try { z.status = await api('/api/status'); } catch { /* der nächste Aufruf meldet es */ }
  const s = z.status;
  $('stand').textContent = [z.katalog?.stand ? T`Preise abgerufen ${zeitpunkt(z.katalog.stand)} Uhr` : null,
    s ? (s.geladen < s.gesamt ? T`Historie ${s.geladen}/${s.gesamt} Std.` : T`Historie bis ${uhrzeit(s.neueste * 1000)} Uhr`) : null].filter(Boolean).join(' · ');
}

async function ladeKatalog() {
  const liga = z.liga;
  const k = await api(`/api/katalog?${new URLSearchParams({ liga })}`);
  if (liga !== z.liga) return false;
  for (const i of k.items) i.such = suchtext(i);
  z.katalog = k;
  z.uniques = k.items.filter((i) => i.kategorie.startsWith('Unique') && i.basis);
  for (const o of $('einheit').options) if (o.value !== 'auto') o.textContent = waehrungsname(o.value, lage);
  z.nachKey = new Map(k.items.map((i) => [i.key, i]));
  const alt = k.fehler.filter((f) => f.alterStand).map((f) => T(f.kategorie));
  const weg = k.fehler.filter((f) => !f.alterStand).map((f) => T(f.kategorie));
  melde([alt.length > 3 && !weg.length ? T`Gerade sind keine neueren Preise abrufbar. Stand: ${zeitpunkt(k.stand)} Uhr.` : alt.length ? T`Älterer Stand, weil der Abruf gerade scheitert: ${alt.join(', ')}.` : '', weg.length ? T`Keine Preise in dieser Liga abrufbar: ${weg.join(', ')}.` : ''].filter(Boolean).join(' '));
  nachKlick(() => { frischeDetail(); zeichneTreffer(); });
  zeigeStand();
  return true;
}

async function neueLiga(liga) {
  z.liga = liga; speicher('liga', liga);
  z.detail = null; zeichneDetail();
  $('inhalt').replaceChildren(h('p', { class: 'leer' }, T('Preise werden geladen …')));
  try {
    if (!(await ladeKatalog())) return;
    for (const f of ['von', 'nach']) if (!z.nachKey.has(z.tausch[f])) z.tausch[f] = null; // gibt es in dieser Liga nicht
    zeichne();
    if (kopiert) pruefeKopiertes(kopiert);
  } catch (e) { zeigePanne(e, () => neueLiga(liga)); }
}

/** Ohne Internet oder bei einer Störung: sagen, was los ist, und einen neuen Versuch anbieten. */
function zeigePanne(e, nochmal) {
  $('inhalt').replaceChildren(h('div', { class: 'leerbild' }, h('h2', {}, T('Keine Verbindung zu den Spieldaten')),
    h('p', {}, T('Prüf dein Internet und versuch es noch einmal. Klappt es dann immer noch nicht, hat vielleicht poe.ninja gerade eine Störung.')),
    h('button', { type: 'button', class: 'haupt', onclick: nochmal }, T('Nochmal versuchen')), h('p', { class: 'leise klein' }, e.message)));
}

// Die Seite selbst steht auf Deutsch in index.html. Das Programmfenster beschriftet seine Knöpfe passend.
document.documentElement.lang = SPRACHE;
window.chrome?.webview?.postMessage(`sprache:${SPRACHE}`);
if (SPRACHE === 'en') {
  const texte = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (texte.nextNode()) texte.currentNode.data = T(texte.currentNode.data);
  for (const e of document.querySelectorAll('[aria-label]')) e.setAttribute('aria-label', T(e.getAttribute('aria-label')));
}
z.ansicht = sessionStorage.getItem('ansicht') ?? 'suche'; // nach dem Umschalten der Sprache im selben Bereich weitermachen
sessionStorage.removeItem('ansicht');

$('reiter').addEventListener('click', (e) => { const a = e.target.closest('button')?.dataset.ansicht; if (a && z.katalog) wechsle(a); });
// Links zur Handelsseite öffnen das Angebotsfenster; mit Strg, Umschalt oder Mausrad wie gewohnt einen neuen Tab.
document.addEventListener('click', (e) => {
  const a = e.target.closest?.('a[href]');
  if (!a || !HANDELSSEITEN.some((s) => a.href.startsWith(s)) || e.ctrlKey || e.shiftKey || e.metaKey) return;
  e.preventDefault();
  // Geht rechts die Handelsseite auf, wird die App schmaler; das angeklickte Item bleibt dabei im Blick.
  addEventListener('resize', () => a.scrollIntoView({ block: 'center' }), { signal: AbortSignal.timeout(1000) });
  oeffneAngebote(a.href);
});
// Im Spiel kopierte Gegenstände landen immer im Item-Prüfer, egal welcher Bereich offen ist: beim Einfügen oder wenn die Taste die App nach vorn holt.
let kopiert = ''; // kam, bevor die Preise geladen waren
async function pruefeKopiertes(text) { kopiert = z.katalog ? '' : text; if (kopiert) return; await pruefeText(text); wechsle('pruefer'); }
document.addEventListener('paste', async (e) => {
  const text = e.clipboardData?.getData('text') ?? '';
  if (!z.katalog) return;
  // Ein Build aus Path of Building landet im Planer, außer man fügt ihn in ein Feld ein (z. B. als Notiz).
  if (istBuild(text) && !e.target.closest?.('input, textarea')) { e.preventDefault(); oeffneImport(text); wechsle('planer'); return; }
  if (!istItemtext(text)) return;
  e.preventDefault();
  await pruefeKopiertes(text);
});
addEventListener('focus', () => { if (z.katalog) frischeAuf(); });
// Die Einstellungen klappen zu, sobald man woanders hinklickt.
document.addEventListener('pointerdown', (e) => { if (!$('einstellungen').contains(e.target)) $('einstellungen').open = false; });
$('einheit').value = z.einheit;
$('einheit').addEventListener('change', (e) => { z.einheit = e.target.value; speicher('einheit', z.einheit); if (z.katalog) { zeichne(); zeichneDetail(); } });
// Nur im eigenen Programmfenster: eine Taste holt die App über das Spiel und wieder weg.
const programm = window.chrome?.webview;
let startzeile = '';
function zurueck() {
  if ($('einstellungen').open) { $('einstellungen').open = false; return true; }
  if (z.detail) { z.detail = null; zeichneDetail(); zeichne(); return true; }
  if (!wege.length) return false;
  wechsle(wege.pop(), false);
  return true;
}
if (programm) {
  richteGamepadEin(programm, zurueck);
  $('gamepad').replaceChildren(h('option', { value: 'sticks' }, T('beide Sticks drücken (L3 + R3)')), h('option', { value: 'start' }, 'Select + Start'), h('option', { value: 'aus' }, T('aus')));
  $('gamepad').addEventListener('change', (e) => programm.postMessage(`gamepad:${e.target.value}`));
  $('mitspiel').addEventListener('click', async () => {
    $('mitspielhinweis').hidden = false;
    try { await navigator.clipboard.writeText(startzeile); $('mitspielhinweis').textContent = T('Kopiert. Jetzt in Steam: Rechtsklick auf Path of Exile 2, „Eigenschaften …“, unter „Allgemein“ bei „Startoptionen“ mit Strg+V einfügen. Danach startet die App klein mit dem Spiel und geht mit ihm wieder zu.'); }
    catch { $('mitspielhinweis').textContent = T`Diese Zeile gehört in Steam bei Path of Exile 2 in die Startoptionen: ${startzeile}`; }
  });
  $('taste').replaceChildren(...[2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((n) => h('option', { value: `F${n}` }, T`mit Taste F${n}`)), h('option', { value: 'aus' }, T('aus')));
  $('taste').addEventListener('change', (e) => programm.postMessage(`taste:${e.target.value}`));
  programm.addEventListener('message', ({ data }) => {
    if (data.startsWith('item:')) { pruefeKopiertes(data.slice(5)); return; }
    if (data === 'pob:fehlt') { pobFehlt(); return; }
    const [art, taste, belegt] = data.split(':');
    if (art === 'gamepad') { $('gamepad').value = taste; zeigeKombi(taste); z.kombi = KOMBI[taste]; if (z.katalog && z.ansicht === 'pruefer') zeichne(); }
    if (art === 'mitspiel') startzeile = data.slice(9);
    if (art !== 'taste') return;
    $('tastenwahl').hidden = false; $('taste').value = taste; z.taste = belegt || taste === 'aus' ? null : taste;
    if (z.katalog && z.ansicht === 'pruefer') zeichne();
    $('tastenhinweis').textContent = belegt ? T`${taste} benutzt schon ein anderes Programm. Nimm eine andere Taste.` : taste === 'aus' ? '' : T`${taste} zeigt die App, nochmal ${taste} bringt dich zurück ins Spiel. Hast du vorher mit Strg+C ein Item kopiert, siehst du gleich seinen Preis. Das Spiel muss dafür im Fenster-Vollbild laufen.`;
    $('tastenhinweis').classList.toggle('warnung', Boolean(belegt));
  });
  for (const x of ['taste:?', 'gamepad:?']) programm.postMessage(x); // fragt nur nach dem Stand
}
for (const b of document.querySelectorAll('#sprache button')) {
  const an = b.dataset.sprache === SPRACHE;
  b.classList.toggle('an', an); b.setAttribute('aria-pressed', String(an));
  b.addEventListener('click', () => { if (an) return; speicher('sprache', b.dataset.sprache); sessionStorage.setItem('ansicht', z.ansicht); location.reload(); });
}
$('liga').addEventListener('change', (e) => neueLiga(e.target.value));

// Neue Preise holt die App nur, wenn sie benutzt wird: beim ersten Klick, Tastendruck oder Hervorholen nach 10 Minuten.
beiBenutzung(async () => {
  if (!z.katalog) return; // beim Start gab es keine Verbindung, dafür ist „Nochmal versuchen“ da
  $('stand').textContent = T('Preise werden geladen …');
  try {
    if (!(await ladeKatalog())) return;
    nachKlick(() => {
      if (z.ansicht === 'markt') zeichneListe(); else if (z.ansicht === 'pruefer') zeichneErgebnis();
      else if (z.ansicht !== 'suche' && !document.activeElement?.matches('input, textarea, select')) zeichne(); // nicht mitten im Tippen
    });
  } catch (e) { melde(T`Aktualisierung fehlgeschlagen: ${e.message}`); zeigeStand(); }
}, 10 * 60_000);
setInterval(zeigeStand, 15_000);

try {
  const [start, merkliste] = await Promise.all([api('/api/start'), api('/api/merkliste'), ladeSuchen(), ladeCharaktere(), SPRACHE === 'de' ? api('/api/handelsnamen').then(setzeHandelsnamen, () => {}) : null]);
  z.kategorien = start.kategorien;
  z.merkliste = merkliste;
  $('liga').replaceChildren(...start.ligen.map((l) => h('option', { value: l.id }, l.name)));
  const letzte = speicher('liga');
  const liga = start.ligen.some((l) => l.id === letzte) ? letzte : start.ligen[0].id;
  $('liga').value = liga;
  await neueLiga(liga);
  zeigeVersion();
} catch (e) { zeigePanne(e, () => location.reload()); }
