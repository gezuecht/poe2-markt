// Gemeinsame Helfer der Oberfläche.
import { SPRACHE, T } from './sprache.js';

export const $ = (id) => document.getElementById(id);
export const speicher = (k, v) => { try { return v === undefined ? localStorage.getItem(k) : localStorage.setItem(k, v); } catch { return null; } };

/** Baut ein Element; Texte werden nie als HTML gelesen. */
export function h(name, attr = {}, ...kinder) {
  const e = document.createElement(name);
  for (const [k, v] of Object.entries(attr ?? {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k in e && k !== 'list' && typeof v !== 'string') e[k] = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...kinder.flat().filter((x) => x !== null && x !== undefined && x !== false));
  return e;
}

/** Meldungen des Servers kommen deutsch an, manche mit Einzelheiten hinten dran. */
const meldungAus = (f) => { const m = /^(.+? nicht abrufbar)([\s\S]*)$/.exec(f); return m ? T(m[1]) + m[2] : T(f); };

export async function api(pfad, optionen) {
  const hole = () => fetch(pfad, optionen);
  // Ist der Dienst im Hintergrund ausgegangen, startet ihn das Fenster sofort neu. So lange wartet die Seite einmal.
  const r = await hole().catch(() => new Promise((ok) => { setTimeout(ok, 1500); }).then(hole)).catch(() => { throw new Error(T('Die App im Hintergrund antwortet nicht. Bitte schließ die App und öffne sie neu.')); });
  const d = await r.json();
  if (!r.ok) throw new Error(d.fehler ? meldungAus(d.fehler) : `HTTP ${r.status}`);
  return d;
}

// Wird beim Klicken zwischen Drücken und Loslassen neu gezeichnet, ist der Knopf weg und der Klick verloren.
// Das passiert, wenn man etwas eintippt und gleich danach einen Knopf drückt. Dann wartet das Neuzeichnen den Klick ab.
let gedrueckt = false;
const wartet = new Set();
const losgelassen = () => { gedrueckt = false; for (const f of [...wartet]) { wartet.delete(f); f(); } };
addEventListener('pointerdown', (e) => { gedrueckt = e.button === 0 && !e.target.closest?.('select'); }, true); // Auswahllisten melden kein Loslassen
addEventListener('click', () => { gedrueckt = false; }, true);
for (const n of ['pointerup', 'pointercancel']) addEventListener(n, () => setTimeout(losgelassen), true);
addEventListener('pointermove', (e) => { if (gedrueckt && !e.buttons) losgelassen(); }, true);
/** Führt "zeichne" sofort aus oder, wenn gerade geklickt wird, gleich nach dem Klick. */
export function nachKlick(zeichne) { if (gedrueckt) wartet.add(zeichne); else zeichne(); }

/** Ruft "tu" auf, wenn die App benutzt wird und der letzte Aufruf mindestens "abstandMs" her ist. Liegt sie nur offen, passiert nichts. */
export function beiBenutzung(tu, abstandMs) {
  let zuletzt = Date.now();
  let laeuft = false;
  const benutzt = async () => {
    if (laeuft || Date.now() - zuletzt < abstandMs) return;
    laeuft = true;
    try { await tu(); } finally { laeuft = false; zuletzt = Date.now(); }
  };
  for (const n of ['focus', 'pointerdown', 'keydown', 'wheel']) addEventListener(n, benutzt, { capture: true, passive: true });
}

export function melde(text) { $('meldung').textContent = text ?? ''; $('meldung').hidden = !text; }

let angebote = null;
/** Zeigt die Handelsseite in einem eigenen Fenster rechts neben der App; jede weitere Suche nutzt dasselbe Fenster. */
export function oeffneAngebote(adresse) {
  const programm = window.chrome?.webview; // im eigenen Programmfenster: rechts neben der App
  if (programm) { programm.postMessage(`angebote:${adresse}`); return; }
  if (angebote && !angebote.closed) { angebote.location.href = adresse; angebote.focus(); return; }
  const breite = Math.min(1100, Math.max(700, Math.round(screen.availWidth * 0.5)));
  const links = (screen.availLeft ?? 0) + screen.availWidth - breite;
  angebote = window.open(adresse, 'poe2-angebote', `popup,width=${breite},height=${screen.availHeight},left=${links},top=${screen.availTop ?? 0}`);
  if (!angebote) melde(T('Der Browser hat das Angebotsfenster blockiert. Erlaub Pop-ups für diese Seite oder klick mit gedrückter Strg-Taste.'));
}

let toastUhr = 0;
/** Kurze Rückmeldung unten, verschwindet von selbst. */
export function toast(text, knopf = null) {
  const zu = () => { $('toast').hidden = true; };
  $('toast').replaceChildren(text, ...(knopf ? [h('button', { type: 'button', onclick: () => { zu(); knopf[1](); } }, knopf[0])] : []));
  $('toast').hidden = false;
  clearTimeout(toastUhr); toastUhr = setTimeout(zu, knopf ? 6000 : 3500);
}

/** Infokasten beim Draufzeigen, wie im Spiel. "inhalt" liefert die Zeilen erst, wenn sie gebraucht werden. */
let tipp = null;
let tippAn = null;
const tippWeg = () => { if (tipp) tipp.hidden = true; };
export function mitTipp(e, inhalt) {
  const zeige = () => {
    if (!tipp) { tipp = h('div', { id: 'tipp', role: 'tooltip' }); document.body.append(tipp); }
    tippAn = e;
    tipp.replaceChildren(...inhalt().filter(Boolean)); tipp.hidden = false;
    const r = e.getBoundingClientRect();
    const links = r.right + 12 + tipp.offsetWidth < innerWidth ? r.right + 12 : r.left - 12 - tipp.offsetWidth;
    tipp.style.left = `${Math.max(8, Math.min(links, innerWidth - tipp.offsetWidth - 8))}px`;
    tipp.style.top = `${Math.max(8, Math.min(r.top, innerHeight - tipp.offsetHeight - 8))}px`;
  };
  e.addEventListener('pointerenter', (x) => { if (x.pointerType === 'mouse') zeige(); });
  e.addEventListener('focus', () => { if (e.matches(':focus-visible')) zeige(); });
  for (const n of ['pointerleave', 'blur', 'click']) e.addEventListener(n, tippWeg);
  return e;
}
addEventListener('scroll', tippWeg, true);
addEventListener('click', tippWeg);
// Verschwindet das Element beim Neuzeichnen, meldet es kein Verlassen mehr.
addEventListener('pointermove', (x) => { if (tippAn && !tippAn.contains(x.target)) { tippAn = null; tippWeg(); } });

/** Lässt ein Bild von einer Stelle in eine Fassung fliegen, die dann aufleuchtet. */
export async function fliege(von, ziel, url) {
  if (!ziel) return;
  if (url && von?.width && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const nach = ziel.getBoundingClientRect();
    const b = h('img', { src: url, alt: '', class: 'flieger', referrerpolicy: 'no-referrer' });
    Object.assign(b.style, { left: `${von.left}px`, top: `${von.top}px`, width: `${von.width}px`, height: `${von.width}px` });
    document.body.append(b);
    ziel.classList.add('wartet');
    const [dx, dy, s] = [nach.left + nach.width / 2 - von.left - von.width / 2, nach.top + nach.height / 2 - von.top - von.width / 2, nach.width / von.width];
    await b.animate([{ transform: 'translate(0,0) scale(1)' }, { transform: `translate(${dx * 0.45}px, ${dy * 0.6 - 50}px) scale(${(1 + s) / 2 + 0.15}) rotate(-8deg)`, offset: 0.5 }, { transform: `translate(${dx}px, ${dy}px) scale(${s})` }], { duration: 420, easing: 'cubic-bezier(.4,0,.3,1)' }).finished.catch(() => {});
    b.remove();
    ziel.classList.remove('wartet');
  }
  ziel.classList.add('eingerastet');
  ziel.addEventListener('animationend', () => ziel.classList.remove('eingerastet'), { once: true });
}

/** "1.234,5", "2,5" und "2.5" werden verstanden, auf Englisch auch "1,234.5". */
export function liesZahl(t) {
  const s = t.replace(/\s/g, '');
  if (SPRACHE === 'en' && /^\d{1,3}(,\d{3})+(\.\d+)?$|\.\d+$/.test(s)) return Number(s.replace(/,/g, ''));
  return Number(s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : /^\d{1,3}(\.\d{3})+$/.test(s) ? s.replace(/\./g, '') : s);
}
