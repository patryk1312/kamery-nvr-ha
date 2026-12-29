// Pozycja „Kamery” w bocznym menu: cały panel rejestratora w ramce.
const ROOT = '/api/kamery_nvr/app/';

class Panel extends HTMLElement {
  set hass(v) {
    const first = !this._hass;
    this._hass = v;
    if (first && this.isConnected) this.begin();
  }
  set narrow(v) { this._narrow = v; if (this.top) this.top.hidden = !v; }

  connectedCallback() {
    this.style.cssText = 'display:flex;flex-direction:column;height:100vh;height:100dvh;background:#111315';
    this.top = document.createElement('div');
    this.top.innerHTML = '<style>.nvr-top{display:flex;align-items:center;height:48px;flex:none;background:var(--app-header-background-color,#111315);color:var(--app-header-text-color,#fff);font-size:18px}.nvr-top[hidden]{display:none}.nvr-top button{width:48px;height:48px;border:0;background:none;color:inherit;font-size:22px}</style><button aria-label="Menu">☰</button><span>Kamery</span>';
    this.top.className = 'nvr-top'; this.top.hidden = !this._narrow;
    this.top.querySelector('button').onclick = () => this.dispatchEvent(new CustomEvent('hass-toggle-menu', {bubbles: true, composed: true}));
    this.note = document.createElement('p');
    this.note.style.cssText = 'color:#fff;padding:0 20px'; this.note.hidden = true;
    this.replaceChildren(this.top, this.note);
    this.onmsg = e => { if (e.origin === location.origin && e.source === this.frame?.contentWindow && e.data === 'kamery-nvr-enter') this.begin(); };
    this.onvis = () => { if (!document.hidden) this.enter().catch(() => {}); };
    this.onhash = () => { if (this.frame && location.hash.length > 1) this.frame.contentWindow.location.hash = location.hash; };
    window.addEventListener('location-changed', this.onhash); window.addEventListener('message', this.onmsg); document.addEventListener('visibilitychange', this.onvis);
    this.timer = setInterval(() => this.enter().catch(() => {}), 10 * 60000);
    if (this._hass) this.begin();
  }
  disconnectedCallback() {
    clearInterval(this.timer); clearTimeout(this.again); this.frame = null;
    window.removeEventListener('location-changed', this.onhash); window.removeEventListener('message', this.onmsg); document.removeEventListener('visibilitychange', this.onvis);
    this.replaceChildren();
  }
  async enter() {
    const r = await this._hass.fetchWithAuth(`${ROOT}ha-enter`, {method: 'POST'});
    if (!r.ok) throw new Error(`${r.status}`);
  }
  async begin() {
    clearTimeout(this.again);
    try {
      await this.enter();
      if (!this.isConnected) return;
      try { localStorage.theme ||= this._hass.themes?.darkMode === false ? 'light' : 'dark'; } catch { /* bez pamięci przeglądarki */ }
      const f = document.createElement('iframe');
      f.src = ROOT + location.hash; f.title = 'Kamery'; f.allow = 'fullscreen; autoplay; picture-in-picture'; f.allowFullscreen = true;
      f.style.cssText = 'flex:1;width:100%;border:0;min-height:0';
      this.frame?.remove(); this.frame = f; this.note.hidden = true; this.append(f);
    } catch {
      this.note.hidden = false; this.note.textContent = 'Brak połączenia z rejestratorem kamer. Spróbuję ponownie za chwilę.';
      this.again = setTimeout(() => this.begin(), 10000);
    }
  }
}
if (!customElements.get('kamery-nvr-panel')) customElements.define('kamery-nvr-panel', Panel);
