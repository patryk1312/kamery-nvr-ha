// Odtwarzacz jednej kamery: obraz na żywo z cofaniem i dźwiękiem oraz nagrania. Ten sam w panelu i w Home Assistant.
import {freeze, fullView, liveView} from './player.js';

const NS = 'http://www.w3.org/2000/svg';
const ICONS = {
  play: 'M8 5v14l11-7z', pause: 'M7 5h3.5v14H7zM13.5 5H17v14h-3.5z',
  back: 'M12 5V2L7 6l5 4V7a6 6 0 1 1-6 6H4a8 8 0 1 0 8-8z', fwd: 'M12 5V2l5 4-5 4V7a6 6 0 1 0 6 6h2a8 8 0 1 1-8-8z',
  mute: 'M4 9v6h4l5 4V5L8 9zM15.5 9.5l5 5M20.5 9.5l-5 5', loud: 'M4 9v6h4l5 4V5L8 9zM16 9a4.5 4.5 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11',
  pip: 'M3 5h18v14H3zM12 12h7v5h-7z', full: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5',
};
const LINED = new Set(['pip', 'full']);
export function glyph(name) {
  const s = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); if (LINED.has(name)) s.setAttribute('class', 'lined');
  p.setAttribute('d', ICONS[name]); s.append(p); return s;
}

export const SCREEN_CSS = `
.screen{position:relative;background:#000;overflow:hidden;color:#fff;font:14px/1.3 system-ui,sans-serif;container-type:inline-size}
.screen .stage,.screen .pan{position:absolute;inset:0;overflow:hidden}.screen .pan{transform-origin:0 0}
.screen live-view{position:absolute;inset:0;display:block}
.screen :is(live-view :is(img,video),.pan>:is(img,video,canvas)){position:absolute;inset:0;width:100%;height:100%;object-fit:var(--fit,contain)}
.screen live-view video{opacity:0}.screen live-view.playing video{opacity:1}.screen live-view img:not([src]),.screen live-view.playing img{visibility:hidden}
/* Warstwy mają różne proporcje. Bez czarnego tła mniejsza wystaje spod większej i widać dwa obrazy naraz. */
.screen live-view:is(.shown,.playing),.screen full-view.on{background:#000}
.screen full-view{position:absolute;inset:0;opacity:0}.screen full-view.on{opacity:1}.screen full-view video{width:100%;height:100%;object-fit:var(--fit,contain)}
.screen .ctl{position:absolute;inset:auto 0 0 0;z-index:3;display:flex;align-items:center;gap:2px;padding:28px 8px 6px;background:linear-gradient(transparent,#000000c4);transition:opacity .15s}
.screen .ctl button{all:unset;box-sizing:border-box;min-width:40px;height:40px;display:grid;place-items:center;border-radius:8px;cursor:pointer;color:#fff;font:600 13px system-ui,sans-serif}
.screen .ctl button:hover{background:#ffffff2e}.screen .ctl button:focus-visible{outline:2px solid #fff;outline-offset:-2px}.screen .ctl button:disabled{opacity:.45;cursor:default}
.screen .ctl svg{width:22px;height:22px;fill:currentColor;stroke:currentColor;stroke-width:1.2;stroke-linejoin:round;stroke-linecap:round}.screen .ctl svg.lined{fill:none;stroke-width:2}
.screen .ctl .now{padding:0 10px;height:28px;min-width:0;border-radius:99px;margin:0 4px;font-variant-numeric:tabular-nums;white-space:nowrap}.screen .ctl .now.on{background:#d11f45;cursor:default}
.screen .ctl .sp{flex:1}
@media(hover:hover){.screen .ctl.quiet{opacity:0}.screen:hover .ctl.quiet,.screen:focus-within .ctl.quiet{opacity:1}}
.screen .ctl{transition:opacity .2s}.screen.idle:not(:has(:focus-visible)) .ctl{opacity:0;pointer-events:none}
@container(max-width:430px){.screen .ctl .wide{display:none}.screen .ctl button{min-width:36px}}
`;

const el = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids.filter(Boolean)); return e; };

/**
 * o: {cam, codecs, fps, full, first, quiet, wide(), now(), say(tekst), video(id)}
 * full: od razu pełna jakość; first: klatka na start; quiet: przyciski tylko po najechaniu; wide(): własne powiększenie; now(): własny powrót na żywo.
 */
export class Screen {
  constructor(o) {
    this.o = o; this.speed = 1;
    this.pan = el('div', 'pan'); this.stage = el('div', 'stage', this.pan);
    const b = (ic, text, fn, cls = '') => { const x = el('button', cls, ICONS[ic] ? glyph(ic) : ic); x.type = 'button'; x.title = text; x.setAttribute('aria-label', text); x.onclick = e => { e.stopPropagation(); fn(); }; return x; };
    this.b = {
      back: b('back', '10 sekund wstecz', () => this.skip(-10)), play: b('pause', 'Pauza', () => this.toggle()), fwd: b('fwd', '10 sekund do przodu', () => this.skip(10), 'wide'),
      now: b('Na żywo', 'Wróć na żywo', () => { if (o.now) o.now(); else if (!o.rec) this.live(); }, 'now on'), speed: b('1×', 'Prędkość', () => this.faster(), 'wide'),
      sound: b('mute', 'Włącz dźwięk', () => this.sound()), pip: b('pip', 'Obraz w obrazie', () => this.pip(), 'wide'), full: b('full', 'Pełny ekran', () => this.wide()),
    };
    if (!document.pictureInPictureEnabled) this.b.pip.style.display = 'none';
    this.ctl = el('div', `ctl${o.quiet ? ' quiet' : ''}`, this.b.back, this.b.play, this.b.fwd, this.b.now, el('span', 'sp'), this.b.speed, this.b.sound, this.b.pip, this.b.full);
    this.el = el('div', 'screen', this.stage, this.ctl);
    if (!o.quiet) { this.wake = () => { this.moved = Date.now(); this.el.classList.remove('idle'); }; for (const t of ['pointermove', 'pointerdown', 'keydown']) this.el.addEventListener(t, this.wake); this.wake(); }
    this.timer = setInterval(() => this.draw(), 500);
    if (!o.rec) this.live(o.first);
  }
  /** Element, na którym działają przyciski. */
  get view() { return this.main?.classList.contains('playing') ? this.main : this.sub; }
  get video() { return this.film ?? (this.loud ? this.loud.video : this.view?.video); }
  live(first) {
    if (!this.film && !this.loud && this.view) { this.speed = 1; this.view.live(); return this.draw(); }
    const o = this.o;
    this.clear(); this.speed = 1;
    this.sub = liveView(o.cam, 'sub', o.fps, !o.full && o.smooth, o.codecs); this.sub.keep = 90;
    this.main = o.full ? liveView(o.cam, 'main') : null;
    if (this.main) {
      this.main.keep = 60;
      // Gdy pełny obraz już idzie, mały pod spodem odpoczywa: dwa naraz przycinają słabsze tablety. Wraca, gdy pełny się urwie.
      const {sub, main} = this;
      main.addEventListener('live', () => { o.quality?.(true); clearTimeout(this.rest); this.rest = setTimeout(() => { if (main.classList.contains('playing') && this.main === main) { sub.inView = false; sub.stop(); } }, 3000); });
      main.addEventListener('lost', () => { clearTimeout(this.rest); if (this.main === main) { sub.inView = true; sub.start(); } });
      this.main.addEventListener('pictures', () => this.fallback());  // przeglądarka nie zna kodeka
    }
    this.pan.replaceChildren(...[first, this.sub, this.main].filter(Boolean));
    this.draw();
  }
  clear() {
    this.loud?.remove(); this.loud = null; this.quietly();
    if (this.film) { this.film.onended = null; this.film.removeAttribute('src'); this.film.load(); this.film = null; }
    this.sub = this.main = null; this.pan.replaceChildren();
  }
  toggle() {
    const v = this.video;
    if (!v) return;
    if (!this.film && !this.loud) v.paused ? this.view.go(this.speed) : (this.quietly(), this.view.hold());
    else v.paused ? v.play().catch(() => {}) : v.pause();
    this.draw();
  }
  skip(s) {
    if (this.film) {
      const v = this.film, to = v.currentTime + s;
      if (to < 0 && this.i) { this.at(this.i - 1, to); } else if (to > v.duration && this.i < this.segs.length - 1) this.at(this.i + 1, to - v.duration); else v.currentTime = Math.max(0, to);
      return;
    }
    this.quietly();
    const got = this.view?.skip(s) ?? 0;
    if (s < 0 && got > -1) this.o.say?.('Dalej wstecz obejrzysz w nagraniach i zdarzeniach.');
    this.draw();
  }
  faster() {
    const all = [1, 2, 4, 0.5];
    this.speed = all[(all.indexOf(this.speed) + 1) % all.length];
    if (this.video && !this.loud && (this.film || this.view.behind)) this.video.playbackRate = this.speed;
    else if (this.speed !== 1) { this.speed = 1; this.o.say?.('Prędkość zmienisz po cofnięciu obrazu.'); }
    this.draw();
  }
  quietly() { this.ear?.remove(); this.ear = null; }
  /** Dźwięk idzie osobno, więc obraz zostaje ten sam i działa też tam, gdzie przeglądarka nie zna kodeka obrazu. */
  async sound() {
    const own = this.film ?? this.loud?.video;
    if (own) { own.muted = !own.muted; return this.draw(); }
    if (this.ear) { this.quietly(); return this.draw(); }
    if (this.view?.behind) this.live();
    await this.attach('audio', e => { this.ear = e; e.video.muted = false; }, () => this.o.say?.('Ta kamera nie wysłała dźwięku.'));
  }
  /** Cały obraz inną drogą, gdy przeglądarka nie zna kodeka. */
  fallback() { return this.attach('', e => { e.classList.add('on'); this.loud = e; this.o.quality?.(true); }, () => this.o.quality?.(false)); }
  async attach(only, ok, fail) {
    const of = this.sub, done = () => { this.b.sound.disabled = false; this.draw(); };
    this.b.sound.disabled = true;
    let e, on = false;
    try {
      e = await fullView(this.o.cam, () => { if (!e.isConnected) return; on = true; ok(e); done(); }, only);
      if (of !== this.sub || !of) return done();
      this.pan.append(e);
    } catch (err) { done(); return this.o.say?.(err.message || 'Nie udało się włączyć dźwięku.'); }
    setTimeout(() => { if (on || !e.isConnected) return; e.remove(); done(); fail(); }, 8000);
  }
  async pip() {
    try { document.pictureInPictureElement ? await document.exitPictureInPicture() : await this.video.requestPictureInPicture(); }
    catch { this.o.say?.('Przeglądarka nie pozwala na obraz w obrazie.'); }
  }
  wide() {
    if (this.o.wide) return this.o.wide();
    if (document.fullscreenElement) return document.exitFullscreen();
    if (this.el.requestFullscreen) this.el.requestFullscreen().catch(() => {}); else this.video?.webkitEnterFullscreen?.();
  }
  /** Odtwarza kolejne pliki nagrania od podanej chwili. */
  rec(segs, at) {
    this.clear();
    const v = this.film = el('video'); v.playsInline = true; v.muted = true; this.segs = segs; this.speed = 1;
    v.onerror = () => { if (v === this.film && v.error) this.o.broken?.(); };
    v.onended = () => { if (this.i < segs.length - 1) this.at(this.i + 1, 0); };
    this.pan.append(v);
    const i = Math.max(0, segs.findLastIndex(s => s.start <= at));
    this.at(i, Math.max(0, at - segs[i].start)); this.draw();
  }
  async at(i, t) {
    const v = this.film; this.i = i;
    const src = this.segs[i].src ?? await this.o.video(this.segs[i].id);
    if (v !== this.film || i !== this.i) return;
    v.onloadedmetadata = () => { v.currentTime = t < 0 ? Math.max(0, v.duration + t) : Math.min(t, Math.max(0, v.duration - 0.2)); v.playbackRate = this.speed; v.play().catch(() => {}); };
    v.src = src;
  }
  image(src, alt) { this.clear(); const i = new Image(); i.src = src; i.alt = alt; this.pan.append(i); this.draw(); }
  /** Zdjęcie tego, co właśnie widać, zapisane na urządzeniu. */
  async shot(name) {
    const f = this.film || this.loud ? grab(this.video) : freeze(this.view), blob = f && await new Promise(r => f.toBlob(r, 'image/jpeg', 0.93));
    if (!blob) return this.o.say?.('Nie ma jeszcze obrazu.');
    const a = el('a'), t = new Date(), file = `${name} ${t.toLocaleDateString('sv')} ${t.toLocaleTimeString('pl-PL').replaceAll(':', '-')}.jpg`;
    if (window.NvrApp?.save) { const r = new FileReader(); r.onload = () => window.NvrApp.save(file, blob.type, r.result.split(',')[1]); r.readAsDataURL(blob); return; }  // okno Androida nie pobiera adresów blob:
    a.href = URL.createObjectURL(blob); a.download = file; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  }
  draw() {
    const {b} = this, v = this.video, set = (x, ic, text) => { if (x.dataset.i === ic) return; x.dataset.i = ic; x.replaceChildren(glyph(ic)); x.title = text; x.setAttribute('aria-label', text); };
    const off = !v || !(v.currentSrc || v.srcObject);
    b.play.disabled = b.back.disabled = b.fwd.disabled = off;
    set(b.play, v?.paused && !off ? 'play' : 'pause', v?.paused && !off ? 'Odtwórz' : 'Pauza');
    const heard = (this.film ?? this.loud?.video ?? this.ear?.video)?.muted === false; set(b.sound, heard ? 'loud' : 'mute', heard ? 'Wycisz' : 'Włącz dźwięk'); b.sound.hidden = !!(this.film && this.segs?.[0]?.src);
    const lag = this.film ? 0 : this.loud ? 0 : this.view?.behind ? this.view.lag : 0, live = !this.film && !lag && !!(this.loud || this.view);
    b.now.classList.toggle('on', live); b.now.textContent = this.film && this.segs ? new Date((this.segs[this.i].start + this.film.currentTime) * 1000).toLocaleTimeString('pl-PL') : live ? 'Na żywo' : lag ? `−${Math.round(lag)} s` : 'Na żywo';
    if (live) this.speed = 1;
    if (this.wake && live && Date.now() - this.moved > 4000 && !v?.paused) this.el.classList.add('idle'); else if (this.wake && !live) this.el.classList.remove('idle');
    b.speed.textContent = `${this.speed}×`.replace('.', ',');
  }
  stop() { clearInterval(this.timer); this.clear(); }
}
function grab(v) {
  if (!v?.videoWidth) return null;
  const c = el('canvas'); c.width = v.videoWidth; c.height = v.videoHeight; c.getContext('2d').drawImage(v, 0, 0); return c;
}

/** Po najechaniu na zdjęcie zdarzenia rusza jego film. src(): adres. */
export function preview(card, src) {
  let v, wait;
  const off = () => { clearTimeout(wait); if (v) { v.removeAttribute('src'); v.load(); v.remove(); v = null; } };
  card.addEventListener('pointerenter', e => {
    if (e.pointerType !== 'mouse') return;
    clearTimeout(wait);
    wait = setTimeout(async () => {
      const url = await src(), img = card.querySelector('img');
      if (!card.matches(':hover') || !img || v) return;
      v = el('video'); v.muted = v.loop = v.playsInline = true; v.src = url;
      v.style.cssText = `position:absolute;left:${img.offsetLeft}px;top:${img.offsetTop}px;width:${img.offsetWidth}px;height:${img.offsetHeight}px;object-fit:cover;border-radius:${getComputedStyle(img).borderRadius};pointer-events:none;opacity:0;transition:opacity .15s;margin:0`;
      v.onplaying = () => { v.style.opacity = 1; }; img.after(v); v.play().catch(() => {});
    }, 180);
  });
  card.addEventListener('pointerleave', off); card.addEventListener('click', off);
  return card;
}

/** Zoom kółkiem i dwoma palcami, przesuwanie przeciąganiem, dwuklik. Zwraca funkcję, która wraca do całości. */
export function zoomable(stage, pan) {
  let z = 1, x = 0, y = 0;
  const pts = new Map();
  const apply = () => {
    const r = stage.getBoundingClientRect();
    x = Math.min(0, Math.max(x, r.width * (1 - z))); y = Math.min(0, Math.max(y, r.height * (1 - z)));
    pan.style.transform = `translate(${x}px,${y}px) scale(${z})`;
  };
  const zoomAt = (cx, cy, k) => {
    const r = stage.getBoundingClientRect(), n = Math.min(8, Math.max(1, z * k)), px = cx - r.left, py = cy - r.top;
    x = px - (px - x) * n / z; y = py - (py - y) * n / z; z = n; apply();
  };
  stage.onwheel = e => { e.preventDefault(); zoomAt(e.clientX, e.clientY, e.deltaY < 0 ? 1.2 : 1 / 1.2); };
  stage.onpointerdown = e => { pts.set(e.pointerId, e); stage.setPointerCapture(e.pointerId); };
  stage.onpointerup = stage.onpointercancel = e => pts.delete(e.pointerId);
  stage.onpointermove = e => {
    const p = pts.get(e.pointerId);
    if (!p) return;
    if (pts.size === 1) { x += e.clientX - p.clientX; y += e.clientY - p.clientY; apply(); }
    else {
      const o = [...pts.values()].find(q => q.pointerId !== e.pointerId);
      const d = q => Math.hypot(q.clientX - o.clientX, q.clientY - o.clientY);
      zoomAt((e.clientX + o.clientX) / 2, (e.clientY + o.clientY) / 2, d(e) / (d(p) || 1));
    }
    pts.set(e.pointerId, e);
  };
  stage.ondblclick = e => z > 1 ? (z = 1, x = y = 0, apply()) : zoomAt(e.clientX, e.clientY, 2.5);
  return () => { z = 1; x = y = 0; apply(); };
}
