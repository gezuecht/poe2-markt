// Bedienung mit dem Gamepad. Das Programmfenster liest die Knöpfe, bewegt den Zeiger und klickt;
// hier steht, wohin das Steuerkreuz springt, was B, LB und RB tun, und die Tastatur auf dem Bildschirm.
import { $, h } from './dom.js';
import { SPRACHE, T } from './sprache.js';

const KLICKBAR = 'button, a[href], input, select, textarea, summary';
const TEXTFELD = 'input:not([type=checkbox], [type=radio]), textarea';
const REIHEN = SPRACHE === 'en' ? ['1234567890', 'qwertyuiop', "asdfghjkl'", 'zxcvbnm,.-'] : ['1234567890', 'qwertzuiopü', 'asdfghjklöä', 'yxcvbnmß,.-'];
export const KOMBI = { sticks: 'L3 + R3', start: 'Select + Start' };

let programm = null;
let tafel = null; // Tastatur oder Auswahlliste, immer nur eine
const zeiger = { x: innerWidth / 2, y: 150 };
const istAn = () => document.body.classList.contains('pad');

const mitte = (r) => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
const klemme = (v, a, b) => Math.max(a, Math.min(v, b));
function zuSehen(e, r = e.getBoundingClientRect()) {
  const m = mitte(r);
  const oben = document.elementFromPoint(m.x, m.y);
  return Boolean(oben) && (e.contains(oben) || oben.contains(e));
}

/** Bewegt den Zeiger auf ein Element; was nicht zu sehen ist, wird vorher in die Mitte gescrollt. */
function zeigeAuf(e, x = null) {
  if (!e?.isConnected) return;
  if (!zuSehen(e)) e.scrollIntoView({ block: 'center', inline: 'nearest' });
  const r = e.getBoundingClientRect();
  const m = mitte(r);
  zeiger.x = x === null ? m.x : klemme(x, r.left + Math.min(14, r.width / 2), r.right - Math.min(14, r.width / 2));
  zeiger.y = m.y;
  programm.postMessage(`zeiger:${Math.round(zeiger.x * devicePixelRatio)},${Math.round(zeiger.y * devicePixelRatio)}`);
}

/** Der nächste Knopf in einer Richtung: Abstand zählt, seitlicher Versatz zählt dreifach, Verdecktes kommt zuletzt. */
function naechster(richtung) {
  const senkrecht = richtung === 'hoch' || richtung === 'runter';
  const vor = richtung === 'runter' || richtung === 'rechts' ? 1 : -1;
  const hier = document.elementFromPoint(zeiger.x, zeiger.y)?.closest(KLICKBAR);
  const o = hier?.getBoundingClientRect() ?? new DOMRect(zeiger.x, zeiger.y, 0, 0);
  const [anfang, ende, links, rechts] = senkrecht ? ['top', 'bottom', 'left', 'right'] : ['left', 'right', 'top', 'bottom'];
  const wert = (r) => {
    const weg = vor > 0 ? r[anfang] - o[ende] : o[anfang] - r[ende];
    if (weg < -Math.min(r[ende] - r[anfang], o[ende] - o[anfang]) / 2 - 1) return null;
    if (((r[anfang] + r[ende]) - (o[anfang] + o[ende])) * vor <= 4) return null;
    const punkt = senkrecht ? zeiger.x : zeiger.y;
    const versatz = Math.max(0, r[links] - o[rechts], o[links] - r[rechts]);
    return Math.max(0, weg) + versatz * 3 + Math.max(0, r[links] - punkt, punkt - r[rechts]) * 0.5;
  };
  const wo = tafel ? [tafel, ...document.querySelectorAll('.vorschlaege:not([hidden])')] : [document];
  let bester = null;
  for (const e of wo.flatMap((w) => [...w.querySelectorAll(KLICKBAR)])) {
    if (e === hier || e.disabled || !e.checkVisibility({ visibilityProperty: true })) continue;
    const r = e.getBoundingClientRect();
    if (r.width < 4 || r.height < 4) continue;
    const w = wert(r);
    if (w === null || (bester && w >= bester.w)) continue;
    const punkte = w + (zuSehen(e, r) ? 0 : 400);
    if (!bester || punkte < bester.w) bester = { e, w: punkte };
  }
  return bester?.e ?? null;
}

function springe(richtung) {
  const e = naechster(richtung);
  if (e) { zeigeAuf(e, richtung === 'hoch' || richtung === 'runter' ? zeiger.x : null); return; }
  if (richtung === 'rechts' && !tafel) { programm.postMessage('zeiger:raus'); return; }
  if (richtung !== 'hoch' && richtung !== 'runter') return;
  let w = document.elementFromPoint(zeiger.x, zeiger.y); // nichts mehr zum Anklicken: weiterscrollen
  while (w && !(w.scrollHeight > w.clientHeight + 2 && /auto|scroll/.test(getComputedStyle(w).overflowY))) w = w.parentElement;
  w?.scrollBy({ top: richtung === 'runter' ? 260 : -260 });
}

// ---------- Tastatur und Auswahlliste ----------
function schliesse(danach = null) {
  if (!tafel) return;
  tafel.remove(); tafel = null;
  if (danach) zeigeAuf(danach);
}

function oeffne(titel, ...inhalt) {
  schliesse();
  // Der Klick auf eine Taste darf dem Textfeld nicht den Fokus nehmen.
  tafel = h('div', { id: 'tafel', role: 'dialog', 'aria-label': titel, onmousedown: (e) => e.preventDefault() }, inhalt.flat(Infinity));
  document.body.append(tafel);
}

function tippe(feld, text) {
  const von = feld.selectionStart; const bis = feld.selectionEnd;
  feld.setRangeText(text ?? '', text === null && von === bis ? Math.max(0, von - 1) : von, bis, 'end');
  feld.dispatchEvent(new InputEvent('input', { bubbles: true }));
}

function tastatur(feld) {
  const zahlen = ['decimal', 'numeric'].includes(feld.inputMode);
  const anzeige = h('div', { class: 'getippt' });
  const zeige = () => { anzeige.textContent = feld.value || feld.placeholder; anzeige.classList.toggle('leise', !feld.value); };
  const fertig = () => { feld.dispatchEvent(new Event('change', { bubbles: true })); schliesse(feld); };
  const taste = (text, tu, klasse = null) => h('button', { type: 'button', class: klasse, onclick: () => { if (!feld.isConnected) { schliesse(); return; } tu(); if (tafel) zeige(); } }, text);
  const zeichen = (z) => taste(z, () => tippe(feld, z));
  const weg = () => taste(T('Löschen'), () => tippe(feld, null), 'breit');
  const ok = () => taste(T('Fertig'), fertig, 'breit haupt');
  oeffne(T('Tastatur'), anzeige, zahlen
    ? [['123', '456', '789'].map((r) => h('div', {}, [...r].map(zeichen))), h('div', {}, zeichen(SPRACHE === 'en' ? '.' : ','), zeichen('0'), weg(), ok())]
    : [REIHEN.map((r) => h('div', {}, [...r].map(zeichen))), h('div', {}, taste(T('Leerzeichen'), () => tippe(feld, ' '), 'leertaste'), weg(), ok())]);
  zeige();
  feld.focus(); feld.setSelectionRange(feld.value.length, feld.value.length);
  zeigeAuf([...tafel.querySelectorAll('button')].find((b) => b.textContent === (zahlen ? '5' : 'g')));
}

function auswahl(feld) {
  oeffne(feld.getAttribute('aria-label') ?? T('Auswahl'), h('div', { class: 'auswahl' }, [...feld.options].map((o) => h('button', { type: 'button', class: o.selected ? 'an' : null, onclick: () => {
    schliesse(feld);
    feld.value = o.value;
    for (const n of ['input', 'change']) feld.dispatchEvent(new Event(n, { bubbles: true }));
  } }, o.textContent))));
  zeigeAuf(tafel.querySelector('.an') ?? tafel.querySelector('button'));
}

function wechsleBereich(schritt) {
  schliesse();
  const l = [...document.querySelectorAll('#reiter button')];
  const b = l[(l.findIndex((x) => x.classList.contains('an')) + schritt + l.length) % l.length];
  b.click(); zeigeAuf(b);
}

/** Hilfezeile unten, solange das Gamepad benutzt wird. */
export function zeigeKombi(kombi) {
  const knopf = (name, art, text) => h('span', {}, h('b', { class: art }, name), text);
  $('padhilfe').replaceChildren(knopf('A', 'a', T('Klicken')), knopf('B', 'b', T('Zurück')), knopf('LB / RB', null, T('Bereich wechseln')), knopf('✚', null, T('Springen')), knopf('LS', null, T('Zeiger')), knopf('RS', null, T('Scrollen')), knopf(KOMBI[kombi] ?? '', null, T('Zurück ins Spiel')));
}

/** "zurueck" schließt das Oberste oder geht einen Bereich zurück und sagt, ob es etwas zu tun gab. */
export function richteGamepadEin(fenster, zurueck) {
  programm = fenster;
  addEventListener('pointermove', (e) => { zeiger.x = e.clientX; zeiger.y = e.clientY; }, true);
  addEventListener('mousedown', (e) => { const s = istAn() && e.target.closest?.('select'); if (s) { e.preventDefault(); auswahl(s); } }, true);
  addEventListener('click', (e) => {
    if (!istAn()) return;
    const feld = e.target.closest?.(TEXTFELD);
    if (feld) tastatur(feld);
    else if (tafel && !tafel.contains(e.target) && !e.target.closest?.('select')) setTimeout(schliesse); // zum Beispiel ein Vorschlag aus der Liste
  }, true);
  const tun = {
    an: () => document.body.classList.add('pad'),
    aus: () => { document.body.classList.remove('pad'); schliesse(); },
    b: () => { if (tafel) schliesse(); else if (!zurueck()) programm.postMessage('pad:leer'); },
    lb: () => wechsleBereich(-1), rb: () => wechsleBereich(1),
  };
  programm.addEventListener('message', ({ data }) => {
    const [art, was] = String(data).split(':');
    if (art !== 'pad') return;
    if (tun[was]) tun[was](); else springe(was);
  });
}
