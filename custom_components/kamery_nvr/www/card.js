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

// --- Bramy i furtki: stan ze sterownika, a przy nim znaczek z tym, co widzi kamera ---
const GATE = {gate: ['gate', 'gate-open'], garage: ['garage', 'garage-open'], door: ['door-closed', 'door-open'], lock: ['lock', 'lock-open-variant'], parking: ['car-off', 'car']};
const SAID = {open: 'Otwarta', closed: 'Zamknięta', opening: 'Otwiera się', closing: 'Zamyka się', locked: 'Zaryglowana', unlocked: 'Odryglowana', locking: 'Rygluje się', unlocking: 'Otwiera się', jammed: 'Zablokowana, sprawdź', on: 'Otwarta', off: 'Zamknięta'};
const OPENED = new Set(['open', 'opening', 'closing', 'unlocked', 'unlocking', 'jammed', 'on']);
const LAG = 45000;  // kamera potwierdza stan po kilku odczytach, więc świeża różnica to jeszcze nie rozbieżność
const spotsNow = () => hub.cams.flatMap(c => (c.spots ?? []).map(s => ({...s, camera: c.id, online: c.online})));
/** Co mówi sterownik (told), co widzi kamera (sees) i czy różnią się na tyle długo, żeby to zgłosić (settled). */
function judge(st, spot, lock) {
  const dead = !st || ['unavailable', 'unknown'].includes(st.state), moving = !dead && /ing$/.test(st.state);
  const told = dead ? null : OPENED.has(st.state), sees = spot?.online && spot.state && spot.sure ? spot.state === spot.states[1] : null, apart = !lock && !moving && told !== null && sees !== null && told !== sees;
  return {told, sees, moving, apart, settled: apart && Date.now() - Math.max(new Date(st.last_changed).getTime(), spot.since * 1000) > LAG};
}
const GATES_CSS = `
.gates{display:grid;gap:8px;padding:10px;grid-template-columns:repeat(var(--cols,auto-fit),minmax(min(100%,var(--min,270px)),1fr))}
.gate{--tone:var(--state-inactive-color,#8a9198);position:relative;display:flex;align-items:center;gap:12px;min-width:0;min-height:68px;box-sizing:border-box;padding:10px;border-radius:18px;background:color-mix(in srgb,var(--tone) 11%,transparent)}
.gate.shut{--tone:#3fa66b}.gate.open{--tone:#e8912d}.gate.clash{--tone:#e5484d}
.gate .main{all:unset;flex:1;min-width:0;display:flex;align-items:center;gap:12px;cursor:pointer;border-radius:12px}
.gate .pic{position:relative;flex:none;width:46px;height:46px;display:grid;place-items:center;border-radius:50%;background:color-mix(in srgb,var(--tone) 24%,transparent);color:var(--tone);--mdc-icon-size:25px}
.gate .eye{position:absolute;right:-5px;bottom:-4px;width:21px;height:21px;display:grid;place-items:center;border-radius:50%;background:var(--mark,#7b838b);color:#fff;--mdc-icon-size:13px;box-shadow:0 0 0 2px var(--ha-card-background,var(--card-background-color,#1c1c1c))}
.gate .eye.yes{--mark:#25804c}.gate .eye.no{--mark:#cf2f36}
.gate .txt{min-width:0;display:grid;gap:1px}.gate b{font-weight:600;font-size:15px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.gate small{font-size:13px;line-height:1.3;color:var(--secondary-text-color)}.gate.clash small{color:var(--primary-text-color)}
.gate .do{display:flex;gap:6px;flex:none}.gate .do button{all:unset;box-sizing:border-box;min-width:44px;height:44px;display:grid;place-items:center;border-radius:14px;cursor:pointer;color:var(--primary-text-color);background:color-mix(in srgb,var(--primary-text-color) 9%,transparent);--mdc-icon-size:22px}
.gate .do button:hover{background:color-mix(in srgb,var(--primary-text-color) 16%,transparent)}.gate :is(button,.main):focus-visible{outline:2px solid var(--primary-color);outline-offset:2px}
.gate .do button.sure{padding:0 14px;background:#c2410c;color:#fff;font-size:14px;font-weight:600}.gate .do button:disabled{opacity:.4;cursor:default}
.gate.turn .pic ha-icon{animation:turn 1.2s ease-in-out infinite alternate}@keyframes turn{to{opacity:.35}}@media(prefers-reduced-motion:reduce){.gate.turn .pic ha-icon{animation:none}}
`;

class GatesCard extends Card {
  check(c) {
    if (c.items && !Array.isArray(c.items)) throw new Error('„items” musi być listą bram');
  }
  set hass(h) { const old = hass; super.hass = h; if (this.rows && old !== h && this.items.some(i => i.entity && old?.states[i.entity] !== h.states[i.entity])) this.paint(); }
  get hass() { return hass; }
  /** Bez listy karta pokazuje wszystko, co kamery rozpoznają. */
  get items() { return this.config.items?.length ? this.config.items.filter(i => i.entity || i.spot) : spotsNow().map(s => ({spot: s.id})); }
  build() {
    this.rows = null; this.grid = el('div', {className: 'gates'}); this.body.replaceChildren(el('style', {textContent: GATES_CSS}), this.grid);
    this.grid.style.setProperty('--cols', this.config.columns || 'auto-fit'); this.grid.style.setProperty('--min', this.config.columns ? '0px' : '270px');
    clearInterval(this.timer); if (this.isConnected) this.timer = setInterval(() => this.paint(), 5000);
  }
  update() { this.timer ??= setInterval(() => this.paint(), 5000); this.paint(); }
  drop() { clearInterval(this.timer); this.timer = null; for (const r of this.rows ?? []) clearTimeout(r.wait); }
  /** Bez rejestratora sterowanie nadal działa, znika tylko znaczek kamery. */
  show() { this.update(); }
  paint() {
    const {items} = this, key = JSON.stringify(items);
    if (key !== this.key || !this.rows) { this.key = key; this.rows = items.map(i => this.row(i)); this.grid.replaceChildren(...(this.rows.length ? this.rows.map(r => r.el) : [el('p', {className: 'none', textContent: 'Dodaj bramę w ustawieniach karty.'})])); }
    const spots = spotsNow(); for (const r of this.rows) this.fresh(r, spots.find(s => s.id === r.item.spot));
  }
  row(item) {
    const r = {item, armed: ''};
    r.icon = ic('gate'); r.eye = el('span', {className: 'eye', hidden: true}); r.name = el('b'); r.text = el('small'); r.acts = el('div', {className: 'do'});
    r.main = el('button', {className: 'main', type: 'button', onclick: () => this.look(r)}, el('span', {className: 'pic'}, r.icon, r.eye), el('span', {className: 'txt'}, r.name, r.text));
    r.el = el('div', {className: 'gate'}, r.main, r.acts); return r;
  }
  /** Kliknięcie pokazuje kamerę, a gdy jej nie ma, szczegóły encji. */
  look(r) {
    if (r.spot?.online) return viewer.open(r.spot.camera, {});
    if (r.item.entity) this.dispatchEvent(new CustomEvent('hass-more-info', {detail: {entityId: r.item.entity}, bubbles: true, composed: true}));
  }
  fresh(r, spot) {
    const {item} = r, st = item.entity && hass.states[item.entity], dead = !!item.entity && (!st || ['unavailable', 'unknown'].includes(st.state)), kind = this.kind(item, st, spot);
    r.spot = spot;
    const lock = kind === 'lock', {told, sees, moving, apart, settled} = judge(st, spot, lock), open = settled ? sees : told ?? sees;
    r.name.textContent = item.name ?? spot?.name ?? st?.attributes.friendly_name ?? item.entity ?? item.spot;
    r.icon.setAttribute('icon', item.icon && !open ? item.icon : `mdi:${GATE[kind][open ? 1 : 0]}`);
    r.el.className = `gate${moving ? ' turn' : ''}${settled ? ' clash' : open === null ? '' : open ? kind === 'parking' ? '' : ' open' : ' shut'}`;
    r.eye.hidden = !spot || lock && sees === null; r.eye.className = `eye${sees === null ? '' : settled ? ' no' : told === null || told === sees ? ' yes' : ''}`;
    const mark = sees === null ? 'help' : settled ? 'exclamation-thick' : apart ? 'dots-horizontal' : 'cctv'; if (r.mark !== mark) { r.mark = mark; r.eye.replaceChildren(ic(mark)); }
    const said = st && !dead ? SAID[st.state] ?? st.state : '', since = t => { const d = (Date.now() - t) / 60000; return d < 1 ? 'przed chwilą' : d < 60 ? `od ${Math.floor(d)} min` : `od ${time(t / 1000)}`; };
    const seen = spot?.state ? spot.state.toLowerCase() : '';
    r.text.textContent = settled ? `Kamera: ${seen}. Sterownik: ${said.toLowerCase()}`
      : item.entity && dead ? `${st ? 'Sterownik nie odpowiada' : `Nie ma encji ${item.entity}`}${sees === null ? '' : `. Kamera: ${seen}`}`
      : st ? `${said} ${moving ? '' : since(spot && !apart && sees !== null ? spot.since * 1000 : new Date(st.last_changed).getTime())}`.trim()
      : sees !== null ? `${spot.state} ${since(spot.since * 1000)}` : hub.ok === false ? 'Brak połączenia z rejestratorem' : item.spot && !spot && hub.ok ? 'Nie ma takiego miejsca w rejestratorze' : 'Kamera nie jest pewna';
    const check = !spot ? '' : sees === null ? 'Kamera nie jest teraz pewna' : settled ? 'Kamera widzi co innego niż sterownik' : apart ? 'Kamera sprawdza' : told === null ? 'Tak widzi kamera' : 'Kamera to potwierdza';
    r.main.setAttribute('aria-label', `${r.name.textContent}: ${r.text.textContent}${check && `. ${check}`}`); r.eye.title = check;
    this.buttons(r, st, dead, open, moving, settled);
  }
  kind(item, st, spot) {
    if (item.entity?.startsWith('lock.')) return 'lock';
    if (GATE[spot?.kind]) return spot.kind;
    return {gate: 'gate', garage: 'garage', door: 'door'}[st?.attributes.device_class] ?? 'gate';
  }
  /** Tylko to, co ma teraz sens. Przy rozbieżności nie wiadomo, komu wierzyć, więc są oba przyciski. */
  buttons(r, st, dead, open, moving, settled) {
    const kinds = {cover: {open: 'open_cover', close: 'close_cover', stop: 'stop_cover'}, lock: {open: 'unlock', close: 'lock'}}, domain = r.item.entity?.split('.')[0], calls = kinds[domain];
    const can = domain === 'cover' ? st?.attributes.supported_features ?? 0 : 3, want = [];
    if (calls && !dead && this.config.buttons !== false && r.item.buttons !== false) {
      if (moving && can & 8) want.push('stop'); else if (moving) want.push('wait');
      else { if ((settled || !open) && can & 1) want.push('open'); if ((settled || open) && can & 2) want.push('close'); }
    }
    if (!want.includes(r.armed)) r.armed = '';
    const key = want.join() + r.armed; if (key === r.shown) return;
    const TEXT = {open: domain === 'lock' ? 'Otwórz furtkę' : 'Otwórz', close: domain === 'lock' ? 'Zarygluj' : 'Zamknij', stop: 'Zatrzymaj', wait: 'W ruchu'}, ICONS = {open: domain === 'lock' ? 'lock-open-variant-outline' : 'arrow-up', close: domain === 'lock' ? 'lock-outline' : 'arrow-down', stop: 'stop', wait: 'dots-horizontal'};
    const focus = this.shadowRoot.activeElement?.dataset.act, mine = r.acts.contains(this.shadowRoot.activeElement); r.shown = key;
    r.acts.replaceChildren(...want.map(w => { const b = btn(ICONS[w], `${TEXT[w]}: ${r.name.textContent}`, () => this.press(r, w, domain, calls)); b.dataset.act = w; b.disabled = w === 'wait'; if (r.armed === w) { b.className = 'sure'; b.textContent = `${TEXT[w].split(' ')[0]}?`; b.setAttribute('aria-label', `Potwierdź: ${TEXT[w]}, ${r.name.textContent}`); } return b; }));
    if (mine) r.acts.querySelector(`[data-act="${focus}"]`)?.focus();
  }
  /** Brama rusza dopiero po drugim naciśnięciu, żeby nie otworzyło jej przypadkowe dotknięcie tabletu. Zatrzymanie działa od razu. */
  async press(r, what, domain, calls) {
    clearTimeout(r.wait);
    if (what !== 'stop' && this.config.confirm !== false && r.item.confirm !== false && r.armed !== what) { r.armed = what; this.paint(); r.wait = setTimeout(() => { r.armed = ''; this.paint(); }, 4000); return; }
    r.armed = ''; this.paint();
    try { await hass.callService(domain, calls[what], {entity_id: r.item.entity}); } catch (e) { say(`${r.name.textContent}: nie udało się. ${e?.message ?? ''}`); }
  }
  getCardSize() { return 1 + this.items.length; }
  getGridOptions() { return {columns: 12, min_columns: 6}; }
  static getStubConfig(h) {
    if (h) hass ??= h; hub.load().catch(() => {});
    const plain = t => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replaceAll('ł', 'l'), left = spotsNow().filter(s => s.kind === 'gate' || s.kind === 'garage'), side = t => /lew|\b1\b/.test(t) ? 1 : /praw|\b2\b/.test(t) ? 2 : 0;
    const all = Object.values(h?.states ?? {}).filter(s => s.entity_id.startsWith('cover.') && ['gate', 'garage', 'door', undefined].includes(s.attributes.device_class) || s.entity_id.startsWith('lock.'));
    const items = all.slice(0, 12).map(s => {
      const text = plain(`${s.attributes.friendly_name ?? ''} ${s.entity_id}`), kind = /garaz|garage/.test(text) ? 'garage' : 'gate';
      const i = s.entity_id.startsWith('cover.') ? left.findIndex(p => p.kind === kind && (kind === 'gate' || side(plain(p.name)) === side(text))) : -1;
      return {entity: s.entity_id, ...(i >= 0 && {spot: left.splice(i, 1)[0].id}), kind};
    });
    // Nazwa bez strony, np. „Garaż”: zostaje jedyne miejsce, którego nikt nie wziął.
    for (const i of items) { const free = left.filter(p => p.kind === i.kind); if (!i.spot && i.entity.startsWith('cover.') && free.length === 1 && items.filter(x => !x.spot && x.kind === i.kind && x.entity.startsWith('cover.')).length === 1) i.spot = left.splice(left.indexOf(free[0]), 1)[0].id; }
    return {items: items.map(({kind, ...i}) => i)};
  }
  static getConfigElement() { return document.createElement('kamery-nvr-bramy-edytor'); }
}

/** Edytor karty bram: lista pozycji, każda z encją i miejscem z kamery. */
class GatesEditor extends HTMLElement {
  setConfig(c) { this.config = c; this.draw(); }
  set hass(h) { hass = h; if (this.forms) for (const f of this.forms) f.hass = h; else this.draw(); }
  connectedCallback() { this.leave = hub.join(() => this.draw()); }
  disconnectedCallback() { this.leave?.(); }
  send(config) { this.config = config; this.dispatchEvent(new CustomEvent('config-changed', {detail: {config}, bubbles: true, composed: true})); }
  form(schema, data, fn) {
    const f = document.createElement('ha-form'); f.hass = hass; f.schema = schema; f.data = data; f.computeLabel = s => ({title: 'Tytuł', columns: 'Liczba kolumn (puste: sama się dobierze)', confirm: 'Potwierdzaj drugim naciśnięciem', buttons: 'Przyciski sterowania', entity: 'Brama lub zamek', spot: 'Co widzi kamera', name: 'Nazwa'})[s.name];
    f.addEventListener('value-changed', e => { e.stopPropagation(); fn(Object.fromEntries(Object.entries(e.detail.value).filter(([, v]) => v !== '' && v !== undefined && v !== null))); }); return f;
  }
  draw() {
    if (!hass || !this.config) return;
    const items = this.config.items ?? [], spots = spotsNow(), key = `${items.length}|${spots.map(s => s.id + s.name)}`;
    if (key === this.key) { this.forms[0].data = this.top; items.forEach((x, i) => { this.forms[i + 1].data = x; }); return; }
    this.key = key; const set = list => this.send({...this.config, items: list});
    const row = [{name: 'entity', selector: {entity: {filter: [{domain: 'cover'}, {domain: 'lock'}]}}}, {name: 'spot', selector: {select: {mode: 'dropdown', options: spots.map(s => ({value: s.id, label: s.name}))}}}, {name: 'name', selector: {text: {}}}];
    const top = this.form([{name: 'title', selector: {text: {}}}, {name: 'columns', selector: {number: {min: 1, max: 6, mode: 'box'}}}, {name: 'buttons', selector: {boolean: {}}}, {name: 'confirm', selector: {boolean: {}}}], this.top, v => { const {type, items: list, visibility, grid_options} = this.config; this.send({type, ...v, items: list, ...(visibility && {visibility}), ...(grid_options && {grid_options})}); });
    const forms = items.map((x, i) => this.form(row, x, v => set((this.config.items ?? []).map((o, j) => j === i ? {...(o.icon && {icon: o.icon}), ...v} : o))));
    this.forms = [top, ...forms];
    const head = 'display:flex;justify-content:space-between;align-items:center;margin:18px 0 6px;font-weight:500', plain = 'font:inherit;color:var(--primary-color);background:none;border:0;padding:10px;cursor:pointer';
    const button = (textContent, onclick) => { const b = el('button', {type: 'button', textContent, onclick}); b.style.cssText = plain; return b; };
    this.replaceChildren(top, ...forms.flatMap((f, i) => { const h = el('div', {}, `Pozycja ${i + 1}`, button('Usuń', () => set(this.config.items.filter((_, j) => j !== i)))); h.style.cssText = head; return [h, f]; }), button('Dodaj bramę lub furtkę', () => set([...(this.config.items ?? []), {entity: ''}])));
  }
  get top() { return {buttons: true, confirm: true, ...this.config}; }
}

// --- Wiersz do zwykłej karty „encje”: ten sam co zawsze, a przed stanem ikonki z tym, co widzi kamera ---
const PILL = 'all:unset;box-sizing:border-box;display:inline-flex;align-items:center;gap:3px;height:28px;padding:0 6px;margin-inline-end:6px;border-radius:14px;vertical-align:middle;flex:none;cursor:pointer;--mdc-icon-size:18px;line-height:0;';
class GateRow extends HTMLElement {
  setConfig(c) {
    if (!c.entity && !c.spot) throw new Error('Podaj „entity” albo „spot”');
    this.config = c; this.row = null; this.marks = [c.entity && c.spot, c.car].filter(Boolean).map(id => ({id, el: el('button', {type: 'button', onclick: e => { e.stopPropagation(); const s = spotsNow().find(x => x.id === id); if (s?.online) viewer.open(s.camera, {}); }})}));
    // Kliknięcie ikonki nie może uruchomić akcji całego wiersza.
    for (const m of this.marks) for (const t of ['pointerdown', 'mousedown', 'touchstart', 'touchend', 'keydown']) m.el.addEventListener(t, e => e.stopPropagation(), {passive: true});
    this.replaceChildren(); this.make(c);
  }
  async make(c) {
    const {type, spot, car, controls, ...rest} = c;
    if (c.entity) {
      const row = (await window.loadCardHelpers()).createRowElement(controls ? rest : {...rest, type: 'simple-entity'});
      if (this.config !== c) return;
      this.row = row; if (hass) row.hass = hass; this.replaceChildren(row); await row.updateComplete; setTimeout(() => this.paint(), 400);
    } else {
      const line = el('button', {type: 'button', onclick: () => { const s = spotsNow().find(x => x.id === spot); if (s?.online) viewer.open(s.camera, {}); }}), icon = ic('car'), name = el('span'), text = el('span');
      line.style.cssText = 'all:unset;box-sizing:border-box;display:flex;align-items:center;width:100%;min-height:40px;cursor:pointer'; icon.style.cssText = 'flex:none;width:40px;text-align:center;line-height:0'; name.style.cssText = 'flex:1;min-width:0;margin-inline:16px 8px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap';
      line.append(icon, name, text); this.own = {line, icon, name, text}; this.replaceChildren(line);
    }
    this.paint();
  }
  set hass(h) { hass = h; if (this.row) this.row.hass = h; this.paint(); }
  connectedCallback() { this.leave = hub.join(() => this.paint()); this.timer = setInterval(() => this.paint(), 5000); }
  disconnectedCallback() { this.leave?.(); clearInterval(this.timer); }
  paint() {
    if (!hass || !this.config || !this.row && !this.own) return;
    const spots = spotsNow(), {config: c} = this;
    if (this.own && !c.entity) {
      const s = spots.find(x => x.id === c.spot), {sees} = judge(null, s), {line, icon, name, text} = this.own, on = sees === true;
      icon.setAttribute('icon', c.icon ?? `mdi:${(GATE[s?.kind] ?? GATE.gate)[on ? 1 : 0]}`); icon.style.color = on ? 'var(--state-active-color,#e8912d)' : 'var(--state-icon-color,#7b838b)';
      name.textContent = c.name ?? s?.name ?? c.spot; text.textContent = sees === null ? hub.ok === false ? 'Brak połączenia' : 'Nie wiadomo' : s.state; line.title = 'Pokaż kamerę'; return;
    }
    // Ikonki stoją wewnątrz wiersza Home Assistant, tuż przed stanem albo przyciskami. Gdyby jego budowa się zmieniła, trafią na koniec wiersza.
    const inside = this.row.shadowRoot?.querySelector('hui-generic-entity-row');
    if (!inside && this.style.display !== 'flex') { this.style.cssText = 'display:flex;align-items:center'; this.row.style.flex = '1'; } else if (inside && this.style.display) { this.style.cssText = ''; this.row.style.flex = ''; }
    const home = inside ?? this, arrows = this.row.shadowRoot?.querySelector('ha-cover-controls')?.shadowRoot;
    // Brama bez zatrzymywania ma w tym miejscu pustą dziurę po przycisku. Bez niej zostaje miejsce na nazwę.
    if (arrows && !arrows.querySelector('style[data-nvr]')) { const s = el('style', {textContent: '.hidden,.invisible{display:none!important}'}); s.dataset.nvr = ''; arrows.append(s); }
    if (this.marks.some(m => m.el.parentNode !== home)) inside ? inside.prepend(...this.marks.map(m => m.el)) : this.append(...this.marks.map(m => m.el));
    for (const m of this.marks) {
      const s = spots.find(x => x.id === m.id), park = m.id === c.car, {sees, apart, settled} = judge(park ? null : hass.states[c.entity], s), tone = sees === null ? '#7b838b' : settled ? '#e5484d' : park ? sees ? '#3b8fe0' : '#7b838b' : sees ? '#e8912d' : '#3fa66b';
      const icons = sees === null ? [park ? 'car' : 'cctv-off'] : park ? [(GATE[s.kind] ?? GATE.parking)[sees ? 1 : 0]] : settled ? ['alert', (GATE[s.kind] ?? GATE.gate)[sees ? 1 : 0]] : [(GATE[s.kind] ?? GATE.gate)[sees ? 1 : 0]];
      const text = !s ? hub.ok ? 'Nie ma takiego miejsca w rejestratorze' : 'Brak połączenia z rejestratorem' : sees === null ? `${s.name}: kamera nie jest teraz pewna` : `${park ? `${s.name}: ` : 'Kamera widzi: '}${s.state.toLowerCase()}${settled ? '. Sterownik podaje co innego' : apart ? '. Sprawdzam' : ''}`, key = icons + tone + text;
      if (m.key === key) continue;
      m.key = key; m.el.style.cssText = `${PILL}color:${tone};background:color-mix(in srgb,${tone} ${settled ? 28 : 18}%,transparent)`; m.el.title = text; m.el.setAttribute('aria-label', text); m.el.replaceChildren(...icons.map(ic));
    }
  }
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
define('kamery-nvr-card', WallCard); define('kamery-nvr-zdarzenia', EventsCard); define('kamery-nvr-kamera', CameraCard); define('kamery-nvr-bramy', GatesCard); define('kamery-nvr-bramy-edytor', GatesEditor); define('kamery-nvr-wiersz', GateRow); define('ll-strategy-dashboard-kamery-nvr', Board);
(window.customCards ??= []).push(
  {type: 'kamery-nvr-bramy', name: 'Kamery NVR: bramy i furtki', description: 'Stan bram ze znaczkiem kamery, która go potwierdza, i przyciski', preview: false},
  {type: 'kamery-nvr-zdarzenia', name: 'Kamery NVR: zdarzenia', description: 'Pasek ostatnich zdarzeń, kliknięcie odtwarza nagranie', preview: false},
  {type: 'kamery-nvr-kamera', name: 'Kamery NVR: jedna kamera', description: 'Obraz na żywo z cofaniem, dźwiękiem i zdjęciem', preview: false},
  {type: 'kamery-nvr-card', name: 'Kamery NVR: wszystkie kamery', description: 'Ściana kamer, ruch zaznaczony ramką', preview: false});
(window.customStrategies ??= []).push({type: 'kamery-nvr', strategyType: 'dashboard', name: 'Kamery NVR', description: 'Gotowy pulpit: zdarzenia, główne kamery i wszystkie kamery'});
