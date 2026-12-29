// Szybki podgląd: od razu zdjęcie, a po chwili obraz na żywo z pamięci serwera.
const Source = window.ManagedMediaSource || window.MediaSource;
const EDGE = 0.6;  // tyle sekund za końcem bufora, żeby obraz był płynny

/** Jedno połączenie dla wszystkich kamer. Każdy podgląd dostaje swój numer. */
class Line {
  constructor(url) { this.url = url; this.users = new Map(); this.n = 0; }
  async open() {
    const url = typeof this.url === 'function' ? await this.url() : this.url;
    if (this.ws || !this.users.size) return;
    const ws = this.ws = new WebSocket(url);
    ws.binaryType = 'arraybuffer';
    ws.onopen = () => { for (const [n, u] of this.users) ws.send(JSON.stringify({id: n, ...u.ask})); };
    ws.onmessage = e => {
      if (typeof e.data === 'string') {
        const m = JSON.parse(e.data), u = this.users.get(m.id);
        if (m.closed) { this.users.delete(m.id); u?.end(); } else if (m.status) u?.news(m.status); else u?.start(m.codecs);
      } else this.users.get(new DataView(e.data).getUint32(0))?.data(new Uint8Array(e.data, 4));
    };
    ws.onclose = () => { if (this.ws === ws) this.ws = null; const all = [...this.users.values()]; this.users.clear(); all.forEach(u => u.end()); };
  }
  /** Zwraca funkcję kończącą odbiór. */
  watch(ask, on) {
    const n = ++this.n;
    this.users.set(n, {ask, ...on});
    clearTimeout(this.idle);
    if (this.ws?.readyState === 1) this.ws.send(JSON.stringify({id: n, ...ask}));
    else if (!this.ws) Promise.resolve(this.open()).catch(() => { this.users.delete(n); on.end(); });
    return () => {
      if (!this.users.delete(n)) return;
      if (this.ws?.readyState === 1) this.ws.send(JSON.stringify({id: n, stop: true}));
      this.idle = setTimeout(() => { if (!this.users.size) this.ws?.close(); }, 20000);
    };
  }
  /** Stan kamer tym samym połączeniem: od razu i po każdej zmianie. Zwraca funkcję kończącą. */
  news(fn, down) {
    let stop = null, timer, on = true;
    const go = () => {
      clearTimeout(timer);
      if (!on || stop || document.hidden) return;
      stop = this.watch({status: true}, {news: fn, end: () => { stop = null; if (!on) return; down?.(); timer = setTimeout(go, 2000); }});
    };
    const vis = () => { if (!document.hidden) return go(); clearTimeout(timer); stop?.(); stop = null; };
    document.addEventListener('visibilitychange', vis); go();
    return () => { on = false; clearTimeout(timer); stop?.(); stop = null; document.removeEventListener('visibilitychange', vis); };
  }
}
/** Pełny adres. Panel działa wprost i pod adresem Home Assistant, więc liczy się od strony. */
const address = path => new URL(path, document.baseURI).href;
/** Skąd brać obraz. Wtyczka Home Assistant podmienia te adresy na swoje. */
export const source = {
  line: new Line(address('api/multi').replace(/^http/, 'ws')),
  picture: cam => `api/snapshot/${cam}.jpg?t=${Date.now()}`,
  sound: cam => address(`api/live/${cam}/main`),
  rtc: address('video-rtc.js'),
  Line,
};

class LiveView extends HTMLElement {
  keep = 15;  // tyle sekund wstecz zostaje w pamięci
  connectedCallback() {
    this.active = true;
    this.img = new Image(); this.img.alt = ''; this.img.onload = () => this.classList.add('shown'); this.img.onerror = () => this.img.removeAttribute('src');
    this.video = document.createElement('video');
    this.video.muted = true; this.video.playsInline = true; this.video.disableRemotePlayback = true;
    this.video.onplaying = () => { this.classList.add('playing'); this.dispatchEvent(new Event('live')); };
    this.replaceChildren(this.img, this.video);
    this.onvis = () => document.hidden ? this.stop() : this.start();
    document.addEventListener('visibilitychange', this.onvis);
    this.seen = new IntersectionObserver(e => { this.inView = e.at(-1).isIntersecting; this.inView ? this.start() : this.stop(); }, {rootMargin: '150px'});
    this.seen.observe(this);
  }
  disconnectedCallback() {
    this.active = false; this.stop();
    this.seen.disconnect(); document.removeEventListener('visibilitychange', this.onvis);
  }
  get cam() { return this.getAttribute('cam'); }
  get quality() { return this.getAttribute('quality') ?? 'sub'; }
  // Na siatce: pełna jakość tylko wtedy, gdy ma wyraźnie więcej klatek i komputer nadąża.
  pick() {
    if (this.quality === 'main') return 'main';
    const [sub, main] = this.fps ?? [0, 0], can = i => { const c = this.codecs?.[i]; return !c || !Source || Source.isTypeSupported(c); };
    // Kodek znamy z góry, więc nie pobieramy strumienia, którego przeglądarka nie odtworzy.
    if (!can(1)) return can(0) ? 'sub' : 'h264';
    return this.smooth && !this.slow && main > 0 && main >= sub * (this.big ? 0.9 : 1.25) ? 'main' : can(0) ? 'sub' : 'h264';
  }
  // Powiększony kafelek dostaje pełną jakość.
  resize(big) {
    if (!!this.big === big) return;
    this.big = big;
    if (this.slow || !this.variant || this.variant === this.pick()) return;
    this.variant = undefined; this.stop(); this.start();
  }
  snapshot() { if (this.quality === 'sub') Promise.resolve(source.picture(this.cam)).then(u => { if (this.active && u) this.img.src = u; }, () => {}); }

  start() {
    if (this.leave || this.poll || !this.active || !this.inView || document.hidden) return;
    clearTimeout(this.retry);
    this.snapshot();
    if (!Source) return this.pictures();
    this.variant ??= this.pick();
    this.queue = [];
    this.last = Date.now();
    const leave = this.leave = source.line.watch({cam: this.cam, quality: this.variant}, {
      start: codecs => { if (leave === this.leave) { this.last = Date.now(); this.open(codecs); } },
      data: part => { if (leave === this.leave) { this.last = Date.now(); this.queue.push(part); this.pump(); } },
      end: () => { if (leave === this.leave) { if (this.quality === 'sub' && this.variant === 'main') { this.slow = true; this.variant = 'sub'; } this.again(); } },
    });
    let seen = null;
    this.watch = setInterval(() => {
      if (Date.now() - this.last > 12000) return this.again();
      const q = this.video.getVideoPlaybackQuality?.();
      if (!q || this.quality === 'main' || this.variant !== 'main') return;
      if (seen) {
        const all = q.totalVideoFrames - seen[0], lost = q.droppedVideoFrames - seen[1];
        if (all > 20 && lost / all > 0.15) { this.slow = true; this.variant = 'sub'; this.stop(); return this.start(); }
      }
      seen = [q.totalVideoFrames, q.droppedVideoFrames];
    }, 4000);
  }
  again() { this.stop(); this.snapshot(); this.retry = setTimeout(() => this.start(), 3000); }

  open(codecs) {
    if (!Source.isTypeSupported(codecs)) {
      // Przeglądarka nie zna kodeka: substream, potem H.264 z serwera, na końcu zdjęcia.
      this.stop();
      if (this.quality === 'main' || this.variant === 'h264') return this.pictures();
      if (this.variant === 'main') this.slow = true;
      this.variant = this.variant === 'main' ? 'sub' : 'h264';
      return this.start();
    }
    const ms = this.ms = new Source();
    ms.addEventListener('sourceopen', () => {
      if (ms !== this.ms || this.sb) return;
      this.sb = ms.addSourceBuffer(codecs);
      this.sb.mode = 'segments';
      this.sb.addEventListener('updateend', () => { this.edge(); this.pump(); });
      this.pump();
    });
    this.video.src = this.url = URL.createObjectURL(ms);
    this.video.play().catch(() => {});
  }
  pump() {
    const sb = this.sb;
    if (!sb || sb.updating || !this.queue.length || this.ms.readyState !== 'open') return;
    try { sb.appendBuffer(this.queue.length === 1 ? this.queue.pop() : join(this.queue.splice(0))); }
    catch { this.again(); }
  }
  edge() {
    const sb = this.sb, v = this.video;
    if (!sb || sb.updating || !v || this.ms.readyState !== 'open') return;
    if (v.error) return this.again();
    if (!sb.buffered.length) return;
    const end = sb.buffered.end(sb.buffered.length - 1), gap = end - v.currentTime;
    if (this.behind) {
      // Cofnięty albo zatrzymany obraz nie goni końca. Po dogonieniu lub 3 minutach wraca na żywo.
      if (gap > 180 || (!v.paused && gap < 0.4)) this.live();
      else if (v.currentTime - sb.buffered.start(0) > this.keep + 10) sb.remove(sb.buffered.start(0), v.currentTime - this.keep);
      return;
    }
    if (gap > 2.5 || gap < 0) v.currentTime = Math.max(sb.buffered.start(sb.buffered.length - 1), end - EDGE);
    v.playbackRate = gap > 1.3 ? 1.08 : 1;
    if (v.paused) v.play().catch(() => {});
    const first = sb.buffered.start(0);
    if (v.currentTime - first > this.keep + 25) sb.remove(first, v.currentTime - this.keep);
  }
  /** Ile sekund obraz jest za tym, co dzieje się teraz. */
  get lag() { const b = this.sb?.buffered; return b?.length ? Math.max(0, b.end(b.length - 1) - this.video.currentTime) : 0; }
  hold() { this.behind = true; this.video.pause(); }
  go(speed = 1) { this.video.playbackRate = speed; this.video.play().catch(() => {}); }
  /** Przewija w pamięci przeglądarki, bez pytania serwera. Zwraca, o ile sekund się udało. */
  skip(s) {
    const b = this.sb?.buffered, v = this.video;
    if (!b?.length) return 0;
    const was = v.currentTime, i = b.length - 1, to = Math.max(b.start(i) + 0.05, was + s);
    if (to >= b.end(i) - 0.5) { this.live(); return s; }
    this.behind = true; v.currentTime = to;
    return to - was;
  }
  live() {
    const b = this.sb?.buffered;
    this.behind = false; this.video.playbackRate = 1;
    if (b?.length) this.video.currentTime = Math.max(b.start(b.length - 1), b.end(b.length - 1) - EDGE);
    this.video.play().catch(() => {});
  }
  pictures() {
    this.dispatchEvent(new CustomEvent('pictures', {bubbles: true}));
    if (this.quality === 'sub') this.poll = setInterval(() => { if (this.img.complete) this.snapshot(); }, 1000);
  }
  stop() {
    clearInterval(this.watch); clearInterval(this.poll); clearTimeout(this.retry);
    const leave = this.leave;
    this.leave = this.poll = this.sb = this.ms = null; this.queue = []; this.behind = false;
    leave?.();
    if (this.classList.contains('playing')) { this.classList.remove('playing'); this.dispatchEvent(new Event('lost')); }
    if (this.url) { this.video.removeAttribute('src'); this.video.load(); URL.revokeObjectURL(this.url); this.url = null; }
  }
}
function join(parts) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.byteLength, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.byteLength; }
  return out;
}
customElements.define('live-view', LiveView);

/** Ostatnia klatka podglądu, do pokazania od razu, zanim ruszy większy obraz. */
export function freeze(view) {
  const from = view?.classList.contains('playing') ? view.video : view?.img, w = from?.videoWidth || from?.naturalWidth;
  if (!w) return null;
  const c = document.createElement('canvas'); c.className = 'frozen'; c.width = w; c.height = from.videoHeight || from.naturalHeight;
  c.getContext('2d').drawImage(from, 0, 0); return c;
}

export function liveView(cam, quality = 'sub', fps, smooth, codecs) {
  const el = document.createElement('live-view');
  el.setAttribute('cam', cam); el.setAttribute('quality', quality);
  el.fps = fps; el.smooth = smooth; el.codecs = codecs;
  return el;
}

/** Obraz z dźwiękiem (WebRTC lub MSE), gdy szybki podgląd nie działa, albo sam dźwięk: only = 'audio'. */
export async function fullView(cam, onplaying, only) {
  const {VideoRTC} = await import(source.rtc);
  if (!customElements.get('full-view')) {
    customElements.define('full-view', class extends VideoRTC {
      constructor() { super(); this.mode = 'webrtc,mse'; }
      oninit() {
        super.oninit();
        this.video.controls = false; this.video.muted = true;
        // Sam dźwięk (nieobsługiwany H.265) nie może zasłonić działającego podglądu.
        const ready = () => { if (this.video.videoWidth || this.media === 'audio') this.dispatchEvent(new Event('ready')); };
        this.video.addEventListener('playing', ready); this.video.addEventListener('resize', ready);
      }
    });
  }
  const el = document.createElement('full-view');
  if (only) el.media = only;
  el.addEventListener('ready', onplaying, {once: true});
  el.src = await source.sound(cam);
  return el;
}
