// Karty Lovelace: zdarzenia, pojedyncza kamera i ściana kamer z rejestratora Kamery NVR.
import {freeze, liveView, source} from './player.js';
import {step} from './back.js';
import {SCREEN_CSS, Screen, preview, zoomable} from './screen.js';

const LABELS = {person: 'Osoba', bicycle: 'Rower', car: 'Auto', motorcycle: 'Motocykl', bus: 'Autobus', truck: 'Ciężarówka', cat: 'Kot', dog: 'Pies', bird: 'Ptak'};
const SOUNDS = {alarm: 'Alarm lub syrena', bark: 'Szczekanie', horn: 'Klakson', baby: 'Płacz dziecka'};
const ICON = {person: 'walk', bicycle: 'bicycle', car: 'car', motorcycle: 'motorbike', bus: 'bus', truck: 'truck', cat: 'cat', dog: 'dog', bird: 'bird'};
const KINDS = Object.keys(LABELS).join();
const PANEL = '/kamery-nvr';

// --- Połączenie: jedno dla wszystkich kart na stronie ---
let hass = null;
const signed = new Map();
/** Podpisany adres. Ten sam przez 50 minut, żeby przeglądarka nie pobierała zdjęć drugi raz. */
function sign(path) {
  const old = signed.get(path);
  if (old && old.until > Date.now()) return old.url;
  const url = hass.callWS({type: 'auth/sign_path', path, expires: 3600}).then(r => r.path);
  signed.set(path, {url, until: Date.now() + 3000000}); url.catch(() => signed.delete(path));
  if (signed.size > 600) for (const k of [...signed.keys()].slice(0, 200)) signed.delete(k);
  return url;
}
const get = path => sign(`/api/kamery_nvr/get/${path}`);
const read = path => hass.callApi('GET', `kamery_nvr/get/${path}`);
const socket = async path => `${location.origin.replace(/^http/, 'ws')}${await sign(path)}`;
// Obraz idzie przez Home Assistant, więc działa też zdalnie i po HTTPS.
source.line = new source.Line(() => socket('/api/kamery_nvr/live'));
source.picture = cam => get(`snapshot/${cam}.jpg`);
source.rtc = new URL('./video-rtc.js', import.meta.url).href;
source.sound = async cam => {
  if (!(await hass.callApi('GET', 'kamery_nvr/rights')).sound) throw new Error('Dźwięk wymaga klucza z pełnym dostępem. Utworzysz go w panelu kamer: Ustawienia, Home Assistant.');
  return socket(`/api/kamery_nvr/sound/${cam}`);
};

const hub = {
  cams: [], ok: null, subs: new Set(), stop: null,
  tell() { for (const f of this.subs) f(); },
  join(fn) {
    this.subs.add(fn); clearTimeout(this.idle);
    this.stop ??= source.line.news(s => { this.cams = s.cameras.filter(c => c.enabled); this.ok = true; this.tell(); }, () => { this.ok = false; this.tell(); });
    if (this.ok !== null) fn();
    return () => { this.subs.delete(fn); this.idle = setTimeout(() => { if (!this.subs.size) { this.stop?.(); this.stop = null; } }, 5000); };
  },
  async load() { if (!this.ok) { this.cams = (await read('status')).cameras.filter(c => c.enabled); } return this.cams; },
};
const camName = id => hub.cams.find(c => c.id === id)?.name ?? id;

// --- Drobiazgi ---
const el = (tag, props = {}, ...kids) => {
  const e = document.createElement(tag), {aria, ...rest} = props;
  Object.assign(e, rest); if (aria) { e.setAttribute('aria-label', aria); e.title = aria; }
  e.append(...kids.flat().filter(Boolean)); return e;
};
const ic = name => { const i = document.createElement('ha-icon'); i.setAttribute('icon', `mdi:${name}`); return i; };
const btn = (icon, aria, onclick, cls = '') => el('button', {type: 'button', className: cls, aria, onclick}, ic(icon));
const time = t => { const d = new Date(t * 1000), today = d.toDateString() === new Date().toDateString(); return d.toLocaleString('pl-PL', {...(!today && {day: 'numeric', month: 'short'}), hour: '2-digit', minute: '2-digit'}); };
const what = e => e.labels.map(l => LABELS[l]).join(', ') || (e.sound ?? '').split(',').filter(Boolean).map(s => SOUNDS[s]).join(', ') || 'Ruch';
const whatIcon = e => e.labels.length ? ICON[e.labels[0]] ?? 'motion-sensor' : e.sound ? 'volume-high' : 'motion-sensor';
const go = path => { history.pushState(null, '', path); window.dispatchEvent(new CustomEvent('location-changed', {detail: {replace: false}})); };
function say(text) { document.querySelector('home-assistant')?.dispatchEvent(new CustomEvent('hass-notification', {detail: {message: text}, bubbles: true, composed: true})); }

const CSS = `
:host{display:block}ha-card{overflow:hidden;height:100%;box-sizing:border-box}h3{margin:0;padding:12px 14px 8px;font-size:16px;font-weight:500}
button{font:inherit;color:inherit}[hidden]{display:none!important}
.none{margin:0;padding:16px;color:var(--secondary-text-color)}
.events{display:flex;gap:8px;overflow-x:auto;padding:10px;scrollbar-width:thin}
.events button{all:unset;box-sizing:border-box;flex:0 0 var(--size,96px);min-width:0;position:relative;cursor:pointer;text-align:center;font-size:12px;color:var(--secondary-text-color);border-radius:12px}
.events button:focus-visible{outline:2px solid var(--primary-color);outline-offset:2px}.events button[aria-current=true] img{box-shadow:0 0 0 2px var(--primary-color)}
.events img{display:block;width:100%;aspect-ratio:1;object-fit:cover;border-radius:12px;background:var(--secondary-background-color,#222);margin-bottom:4px}
.events ha-icon{position:absolute;right:5px;top:5px;color:#fff;background:#000000a8;border-radius:7px;padding:3px;--mdc-icon-size:15px;line-height:0}
.events span{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.foot{display:flex;align-items:center;gap:8px;padding:6px 6px 6px 14px;min-height:44px}.foot b{flex:1;min-width:0;font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dot{width:9px;height:9px;border-radius:50%;background:#43a86b;flex:none}.dot.rec{background:#e5383b}.dot.off{background:var(--disabled-text-color,#888)}
.foot button,.top button{all:unset;box-sizing:border-box;width:40px;height:40px;display:grid;place-items:center;border-radius:50%;cursor:pointer;color:var(--secondary-text-color);--mdc-icon-size:21px}
.foot button:hover,.top button:hover{background:color-mix(in srgb,currentColor 14%,transparent)}.foot button:focus-visible,.top button:focus-visible{outline:2px solid var(--primary-color)}
.chip{font-size:12px;font-weight:600;background:#e5484d;color:#fff;border-radius:6px;padding:2px 8px;white-space:nowrap}
.menu{position:relative}.menu div{position:absolute;right:0;bottom:44px;z-index:6;min-width:210px;background:var(--card-background-color,#1c1c1c);color:var(--primary-text-color);border:1px solid var(--divider-color);border-radius:12px;box-shadow:0 8px 24px #0006;padding:6px}
.menu div button{width:100%;height:42px;border-radius:8px;display:flex;align-items:center;gap:12px;padding:0 12px;color:inherit}
.one{aspect-ratio:16/9;--fit:cover}.one .stage{cursor:pointer}.lost{position:absolute;inset:0;z-index:2;display:grid;place-content:center;justify-items:center;gap:6px;color:#b9bec4;background:#15171acc;--mdc-icon-size:34px;font-size:13px;pointer-events:none}
.grid{display:grid;gap:4px;padding:4px;grid-template-columns:repeat(var(--cols,auto-fill),minmax(min(100%,var(--min,200px)),1fr))}
.tile{all:unset;box-sizing:border-box;position:relative;aspect-ratio:16/9;background:#000;border-radius:8px;overflow:hidden;cursor:pointer;color:#fff}
.tile::after{content:'';position:absolute;inset:0;border-radius:8px;pointer-events:none;z-index:3}.tile.moving::after{box-shadow:inset 0 0 0 3px #e5484d}.tile:focus-visible::after{box-shadow:inset 0 0 0 3px var(--primary-color)}
.tile .label{position:absolute;left:6px;bottom:6px;z-index:3;max-width:calc(100% - 12px);box-sizing:border-box;display:flex;align-items:center;gap:6px;background:#000000b0;padding:3px 9px;border-radius:99px;font-size:12px}.tile .label b{font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tile .chip{position:absolute;right:6px;top:6px;z-index:3}
.tile live-view{position:absolute;inset:0;display:block;pointer-events:none}.tile live-view :is(img,video){position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.tile live-view video{opacity:0}.tile live-view.playing video{opacity:1}.tile live-view img:not([src]),.tile live-view.playing img{visibility:hidden}
`;
const VIEWER = `
dialog{border:0;padding:0;width:100vw;height:100dvh;max-width:none;max-height:none;background:#0c0d0f;color:#f1f3f5;font:15px/1.4 system-ui,sans-serif}dialog[open]{display:flex;flex-direction:column}dialog:focus{outline:none}
.top{display:flex;align-items:center;gap:8px;padding:8px 12px;padding-top:max(8px,env(safe-area-inset-top))}.top b{flex:1;min-width:0;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.top b{font-size:17px}.top button{color:#f1f3f5;background:#262a2e}.top button:hover{background:#3a4046}
.watch{flex:1;min-height:0;display:flex;flex-direction:column}.watch .screen{flex:1;min-height:0;min-width:0}.events{flex:none;min-height:104px;padding-bottom:max(10px,env(safe-area-inset-bottom));--size:84px;--secondary-text-color:#a3abb3}
@media(min-width:701px){.watch{flex-direction:row;gap:10px;padding:0 10px 10px}.watch .screen{border-radius:16px}.events{flex:0 0 132px;flex-direction:column;overflow:hidden auto;padding:3px 8px 3px 3px;--size:auto}.events img{aspect-ratio:4/3}}
@media(max-width:700px){.top{gap:5px}.top b{font-size:15px;line-height:1.25;white-space:normal;max-height:2.5em}}
@media(max-width:700px) and (orientation:portrait){.watch .screen{flex:none;aspect-ratio:16/9}.events{flex:1;min-height:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(92px,1fr));grid-auto-rows:max-content;align-content:start;overflow:hidden auto;padding:12px}}
.note{margin:0;padding:6px 16px;background:#262a2e;font-size:14px}`;

/** Rząd zdarzeń. Zmienia tylko to, co nowe, więc nic nie mruga. */
async function fill(box, list, pick, name) {
  const keyOf = e => `${e.id}:${e.labels.join()}:${Math.round(e.score * 100)}:${e.sound ?? ''}:${e.clip ?? 0}`, old = new Map([...box.children].map(b => [b.dataset.key, b]));
  const all = await Promise.all(list.map(async e => {
    const key = keyOf(e), was = old.get(key);
    if (was) { was.onclick = () => pick(e); return was; }
    const b = el('button', {type: 'button', aria: `${what(e)}, ${camName(e.camera)}, ${time(e.start)}`, onclick: () => pick(e)},
      el('img', {src: await get(`events/${e.id}/card.jpg?v=${e.labels.length}${Math.round(e.score * 100)}`), alt: '', loading: 'lazy', decoding: 'async'}), ic(whatIcon(e)), el('span', {textContent: time(e.start)}), name && el('span', {textContent: camName(e.camera)}));
    if (e.clip) preview(b, () => get(`events/${e.id}.mp4`));
    b.dataset.key = key; b.dataset.id = e.id; return b;
  }));
  box.replaceChildren(...all);
}
const recentOf = async (cams, limit, motion) => {
  const q = `events?limit=${limit}${motion ? '' : `&labels=${KINDS},sound`}`;
  if (cams?.length === 1) return read(`${q}&camera=${cams[0]}`);
  if (!cams?.length) return read(q);
  return (await Promise.all(cams.map(c => read(`${q}&camera=${c}`)))).flat().sort((a, b) => b.start - a.start).slice(0, limit);
};

// --- Duże okno: obraz na żywo, zdarzenia i nagrania jednej kamery ---
const viewer = {
  open(cam, {first, event, motion} = {}) {
    if (!this.dlg) {
      const host = el('div'), root = host.attachShadow({mode: 'open'});
      this.dlg = el('dialog', {onclose: () => { if (this.dlg.open) return; this.left?.(); this.left = this.leftEvent = null; this.close(); }}); this.dlg.addEventListener('cancel', e => { e.preventDefault(); this.back(); }); this.dlg.addEventListener('keydown', e => { if (e.target.closest('input')) return; const d = {ArrowLeft: -1, ArrowRight: 1}[e.key]; if (d) this.next(d); });
      root.append(el('style', {textContent: CSS + SCREEN_CSS + VIEWER}), this.dlg); document.body.append(host);
    }
    this.close(true); this.cam = cam; this.motion = motion;
    const c = hub.cams.find(x => x.id === cam) ?? {id: cam, name: cam}, {dlg} = this;
    this.title = el('b'); this.note = el('p', {className: 'note', hidden: true}); this.note.setAttribute('role', 'status'); this.row = el('div', {className: 'events'});
    this.screen = new Screen({cam, codecs: c.codecs, fps: c.fps, full: true, first, say: t => this.say(t), now: () => { if (!this.event) this.screen.live(); else if (this.leftEvent) this.back(); else this.live(); }, broken: () => this.event && this.photo(this.event, 'Ta przeglądarka nie odtworzy filmu z tej kamery (H.265). Pokazuję zdjęcie.'), video: id => get(`video/${id}`)});
    this.whole = zoomable(this.screen.stage, this.screen.pan);
    dlg.replaceChildren(el('div', {className: 'top'}, btn('arrow-left', 'Wróć', () => this.back()), this.title, btn('camera', 'Zapisz zdjęcie', () => this.screen.shot(c.name)), btn('chevron-left', 'Poprzednia kamera', () => this.next(-1)), btn('chevron-right', 'Następna kamera', () => this.next(1)),
      btn('history', 'Nagrania w panelu', () => { dlg.close(); go(`${PANEL}#rec/${cam}/${Math.floor((this.event?.start ?? Date.now() / 1000 - 60))}`); })), this.note, el('div', {className: 'watch'}, this.screen.el, this.row));
    this.name(c.name);
    if (!dlg.open) { dlg.tabIndex = -1; dlg.showModal(); dlg.focus(); hub.subs.forEach(f => f.hold?.(true)); this.left = step(() => { this.left = null; dlg.close(); }); }
    this.leave = hub.join(() => this.update()); this.update();
    if (event) this.play(event);
  },
  /** Jedno „wstecz”: z odtwarzanego zdarzenia na żywo, a stamtąd do pulpitu. */
  back() { if (this.leftEvent) { this.leftEvent(); this.leftEvent = null; this.live(); } else this.dlg.close(); },
  live() { this.event = null; this.mark(); this.whole(); this.name(camName(this.cam)); this.screen.live(); },
  name(t) { this.title.textContent = t; },
  say(t) { this.note.textContent = t; this.note.hidden = !t; clearTimeout(this.hush); this.hush = setTimeout(() => { this.note.hidden = true; }, 6000); },
  async update() {
    const c = hub.cams.find(x => x.id === this.cam), key = c && [c.id, c.last, c.moving, c.labels, c.filmed].join();
    if (!c || key === this.key) return;
    this.key = key; const {cam, row} = this;
    try { const list = await recentOf([cam], 40, this.motion); if (cam === this.cam) { await fill(row, list, e => { if (!this.event && !this.leftEvent) this.leftEvent = step(() => { this.leftEvent = null; this.live(); }); this.play(e); }); this.mark(); if (!list.length) row.replaceChildren(el('p', {className: 'none', textContent: 'Brak zdarzeń z tej kamery.'})); } } catch { this.key = null; }
  },
  mark() { for (const b of this.row.children) b.setAttribute('aria-current', `${!!this.event && +b.dataset.id === this.event.id}`); },
  async play(e) {
    this.event = e; this.mark(); this.whole(); this.name(`${camName(e.camera)}, ${what(e).toLowerCase()}, ${time(e.start)}`);
    const {screen} = this, segs = await read(`segments/${e.camera}?start=${e.start - 3}&end=${(e.end ?? e.start) + 20}`).catch(() => []);
    if (screen !== this.screen || e !== this.event) return;
    if (segs.length) return screen.rec(segs, e.start - 3);
    if (e.clip) { const src = await get(`events/${e.id}.mp4`); if (screen === this.screen && e === this.event) screen.rec([{start: e.clip_at, src}], e.clip_at); return; }
    this.photo(e, 'Z tej chwili jest tylko zdjęcie, bo kamera wtedy nie nagrywała.');
  },
  async photo(e, why) { const {screen} = this, src = await get(`events/${e.id}.jpg`); if (screen !== this.screen || e !== this.event) return; screen.image(src, 'Zdjęcie ze zdarzenia'); this.say(why); },
  next(d) { const all = hub.cams, i = all.findIndex(c => c.id === this.cam); if (all.length > 1) { this.leftEvent?.(); this.leftEvent = null; this.open(all[(i + d + all.length) % all.length].id, {motion: this.motion}); } },
  close(again) { this.leave?.(); this.leave = null; this.screen?.stop(); this.screen = this.event = this.key = null; if (!again) { this.dlg.replaceChildren(); hub.subs.forEach(f => f.hold?.(false)); } },
};

// --- Wspólna część kart ---
class Card extends HTMLElement {
  setConfig(config) {
    if (config.cameras && !Array.isArray(config.cameras)) throw new Error('„cameras” musi być listą');
    this.check?.(config); this.config = config;
    if (!this.shadowRoot) this.attachShadow({mode: 'open'});
    this.drop(); this.body = el('div'); this.card = el('ha-card', {}, config.title && el('h3', {textContent: config.title}), this.body);
    this.shadowRoot.replaceChildren(el('style', {textContent: CSS + SCREEN_CSS}), this.card);
    this.build(); if (this.leave) this.show();
  }
  set hass(h) { hass = h; this.start(); }
  connectedCallback() { this.start(); }
  start() {
    if (!hass || !this.isConnected || this.leave || !this.config) return;
    const f = () => this.show(); f.hold = on => this.hold?.(on); this.leave = hub.join(f);
  }
  disconnectedCallback() { this.leave?.(); this.leave = null; this.drop(); if (this.config) this.build(); }
  drop() {}
  show() {
    if (hub.ok === false && !hub.cams.length) { this.lost ??= el('p', {className: 'none', textContent: 'Brak połączenia z rejestratorem. Próbuję ponownie.'}); if (!this.lost.isConnected) this.card.append(this.lost); return; }
    this.lost?.remove(); this.update();
  }
  get list() { const want = this.config.cameras, all = hub.cams.filter(c => !want?.length || want.includes(c.id)); return want?.length ? all.sort((a, b) => want.indexOf(a.id) - want.indexOf(b.id)) : all; }
}
const pickCams = (name, multiple) => ({name, selector: {select: {multiple, custom_value: true, mode: 'dropdown', options: hub.cams.map(c => ({value: c.id, label: c.name}))}}});
const form = (schema, labels) => ({schema, computeLabel: s => labels[s.name] ?? s.name});
const TEXT = {title: 'Tytuł', camera: 'Kamera', cameras: 'Kamery (puste: wszystkie)', limit: 'Ile zdarzeń', motion: 'Pokaż też sam ruch', names: 'Nazwy kamer pod zdjęciami', columns: 'Liczba kolumn (puste: sama się dobierze)', smooth: 'Płynniejszy obraz, więcej danych'};

class EventsCard extends Card {
  build() { this.box = el('div', {className: 'events'}); this.empty = el('p', {className: 'none', textContent: 'Jeszcze nic nie wykryto.', hidden: true}); this.body.replaceChildren(this.box, this.empty); this.key = null; }
  update() {
    const key = this.list.map(c => [c.id, c.last, c.moving, c.labels, c.filmed].join()).join('|');
    if (key === this.key) return;
    const wait = this.key === null ? 0 : 400; this.key = key; clearTimeout(this.soon);
    this.soon = setTimeout(async () => {
      try {
        const list = await recentOf(this.config.cameras, Math.min(100, this.config.limit || 20), this.config.motion);
        await fill(this.box, list, e => viewer.open(e.camera, {event: e, motion: this.config.motion}), this.config.names !== false); this.empty.hidden = !!list.length; this.box.hidden = !list.length;
      } catch { this.key = undefined; }
    }, wait);
  }
  drop() { clearTimeout(this.soon); }
  getCardSize() { return 3; }
  getGridOptions() { return {columns: 'full', min_columns: 6}; }
  static getStubConfig() { return {title: 'Zdarzenia'}; }
  static getConfigForm() { return form([{name: 'title', selector: {text: {}}}, pickCams('cameras', true), {name: 'limit', selector: {number: {min: 5, max: 100, mode: 'box'}}}, {name: 'names', default: true, selector: {boolean: {}}}, {name: 'motion', selector: {boolean: {}}}], TEXT); }
}

class CameraCard extends Card {
  check(c) { if (!c.camera) throw new Error('Wybierz kamerę („camera”)'); }
  build() {
    this.cam = null; this.dot = el('i', {className: 'dot'}); this.label = el('b'); this.chip = el('span', {className: 'chip', hidden: true}); this.holder = el('div');
    const item = (icon, text, fn) => el('button', {type: 'button', onclick: () => { this.menu.hidden = true; fn(); }}, ic(icon), text), id = this.config.camera;
    this.menu = el('div', {hidden: true}, item('history', 'Nagrania', () => go(`${PANEL}#rec/${id}/${Math.floor(Date.now() / 1000 - 60)}`)), item('bell-outline', 'Zdarzenia', () => go(`${PANEL}#events/${id}`)), item('cog-outline', 'Ustawienia kamery', () => go(`${PANEL}#camera/${id}`)));
    this.away = e => { if (!e.composedPath().includes(this.menu.parentNode)) this.menu.hidden = true; };
    this.body.replaceChildren(this.holder, el('div', {className: 'foot'}, this.dot, this.label, this.chip, btn('camera', 'Zapisz zdjęcie', () => this.screen?.shot(this.label.textContent)), el('span', {className: 'menu'}, btn('dots-vertical', 'Więcej', () => { this.menu.hidden = !this.menu.hidden; }), this.menu)));
    document.addEventListener('click', this.away);
  }
  big() { viewer.open(this.config.camera, {first: this.screen && freeze(this.screen.view), motion: this.config.motion}); }
  hold(on) { this.held = on; const v = this.screen; if (!v) return; if (on) { v.quietly(); v.sub && (v.sub.inView = false, v.sub.stop()); } else if (v.sub) { v.sub.inView = true; v.sub.start(); } }
  update() {
    const c = hub.cams.find(x => x.id === this.config.camera);
    this.label.textContent = c?.name ?? this.config.camera;
    if (!c) { this.dot.className = 'dot off'; return; }
    if (!this.screen) {
      this.off = el('div', {className: 'lost', hidden: true}, ic('video-off-outline'), 'Brak sygnału');
      this.screen = new Screen({cam: c.id, codecs: c.codecs, fps: c.fps, smooth: this.config.smooth !== false, quiet: true, say, wide: () => this.big()});
      this.screen.stage.onclick = () => this.big();
      this.screen.el.classList.add('one'); this.screen.el.append(this.off); this.holder.replaceChildren(this.screen.el);
    }
    this.off.hidden = c.online; this.dot.className = `dot${!c.online ? ' off' : c.recording ? ' rec' : ''}`; this.dot.title = !c.online ? 'Brak sygnału' : c.recording ? 'Nagrywa' : 'Działa';
    this.chip.hidden = !c.moving; this.chip.textContent = c.labels.map(l => LABELS[l]).join(', ') || 'Ruch';
  }
  drop() { this.screen?.stop(); this.screen = null; document.removeEventListener('click', this.away); }
  getCardSize() { return 5; }
  getGridOptions() { return {columns: 12, min_columns: 6}; }
  static getStubConfig() { hub.load().catch(() => {}); return {camera: hub.cams[0]?.id ?? ''}; }
  static getConfigForm() { return form([{...pickCams('camera', false), required: true}, {name: 'title', selector: {text: {}}}, {name: 'smooth', default: true, selector: {boolean: {}}}], TEXT); }
}

class WallCard extends Card {
  build() {
    this.key = null; this.grid = el('div', {className: 'grid'}); this.body.replaceChildren(this.grid);
    this.grid.style.setProperty('--cols', this.config.columns || 'auto-fill'); this.grid.style.setProperty('--min', this.config.columns ? '0px' : '200px');
  }
  update() {
    const {list} = this, key = list.map(c => c.id).join();
    if (key !== this.key) { this.key = key; this.grid.replaceChildren(...list.map(c => this.tile(c))); }
    list.forEach((c, i) => {
      const t = this.grid.children[i], tag = t.querySelector('.chip'), text = c.moving ? c.labels.map(l => LABELS[l]).join(', ') || 'Ruch' : '';
      t.classList.toggle('moving', c.moving); t.querySelector('.label b').textContent = c.name; t.querySelector('.lost').hidden = c.online; t.querySelector('.dot').className = `dot${!c.online ? ' off' : c.recording ? ' rec' : ''}`;
      tag.hidden = !text; tag.textContent = text; t.setAttribute('aria-label', `${c.name}${c.online ? text && `, ${text}` : ', brak sygnału'}. Powiększ`);
    });
  }
  tile(c) {
    return el('button', {className: 'tile', type: 'button', onclick: e => viewer.open(c.id, {first: freeze(e.currentTarget.querySelector('live-view')), motion: this.config.motion})},
      liveView(c.id, 'sub', c.fps, this.config.smooth !== false, c.codecs), el('div', {className: 'lost', hidden: true}, ic('video-off-outline')), el('span', {className: 'label'}, el('i', {className: 'dot'}), el('b')), el('span', {className: 'chip', hidden: true}));
  }
  hold(on) { this.grid.querySelectorAll('live-view').forEach(v => { v.inView = !on; on ? v.stop() : v.start(); }); }
  drop() { this.grid?.replaceChildren(); this.key = null; }
  getCardSize() { return 6; }
  getGridOptions() { return {columns: 'full', min_columns: 6}; }
  static getStubConfig() { return {}; }
  static getConfigForm() { return form([{name: 'title', selector: {text: {}}}, pickCams('cameras', true), {name: 'columns', selector: {number: {min: 1, max: 8, mode: 'box'}}}, {name: 'smooth', default: true, selector: {boolean: {}}}], TEXT); }
}

// --- Gotowy pulpit: zdarzenia, trzy główne kamery i wszystkie kamery ---
class Board extends HTMLElement {
  static async generate(config, h) {
    hass = h;
    const cams = await hub.load().catch(() => []), main = config.main?.length ? config.main : [...cams.filter(c => c.online), ...cams.filter(c => !c.online)].slice(0, 3).map(c => c.id);
    const t = new Date().getHours(), part = (heading, icon, ...cards) => ({type: 'grid', column_span: 3, cards: [{type: 'heading', heading, icon}, ...cards]});
    return {title: 'Kamery', views: [{title: 'Kamery', path: 'kamery', icon: 'mdi:cctv', type: 'sections', max_columns: 3, sections: [
      part(`${t < 5 || t >= 18 ? 'Dobry wieczór' : 'Dzień dobry'}${h.user?.name ? `, ${h.user.name}` : ''}`, 'mdi:hand-wave-outline', {type: 'custom:kamery-nvr-zdarzenia', limit: 30, grid_options: {columns: 'full'}}),
      part('Główne kamery', 'mdi:cctv', ...main.map(camera => ({type: 'custom:kamery-nvr-kamera', camera, grid_options: {columns: 12}}))),
      part('Wszystkie kamery', 'mdi:view-grid-outline', {type: 'custom:kamery-nvr-card', ...(config.columns && {columns: config.columns}), smooth: config.smooth ?? false, grid_options: {columns: 'full'}})]}]};
  }
}

const define = (name, cls) => { if (!customElements.get(name)) customElements.define(name, cls); };
define('kamery-nvr-card', WallCard); define('kamery-nvr-zdarzenia', EventsCard); define('kamery-nvr-kamera', CameraCard); define('ll-strategy-dashboard-kamery-nvr', Board);
(window.customCards ??= []).push(
  {type: 'kamery-nvr-zdarzenia', name: 'Kamery NVR: zdarzenia', description: 'Pasek ostatnich zdarzeń, kliknięcie odtwarza nagranie', preview: false},
  {type: 'kamery-nvr-kamera', name: 'Kamery NVR: jedna kamera', description: 'Obraz na żywo z cofaniem, dźwiękiem i zdjęciem', preview: false},
  {type: 'kamery-nvr-card', name: 'Kamery NVR: wszystkie kamery', description: 'Ściana kamer, ruch zaznaczony ramką', preview: false});
(window.customStrategies ??= []).push({type: 'kamery-nvr', strategyType: 'dashboard', name: 'Kamery NVR', description: 'Gotowy pulpit: zdarzenia, główne kamery i wszystkie kamery'});
