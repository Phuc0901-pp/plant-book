const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { describe, it, expect } = require('../test-framework');
const { scanZeroComments } = require('../e2e_iot/guardrail-scanners');

const rootDir = path.resolve(__dirname, '../../..');
const readText = (rel) => fs.readFileSync(path.join(rootDir, rel), 'utf8');
const DECEPTIVE_CERT_RE = /đạt chứng nhận|ISO Certified|chứng chỉ quốc tế/i;

function createDomSandbox() {
  const listeners = {};
  const idMap = new Map();
  const VoidTags = new Set(['i', 'path']);

  class MockClassList {
    constructor(el) { this.el = el; }
    _list() { return (this.el._className || '').split(/\s+/).filter(Boolean); }
    _save(arr) { this.el._className = arr.join(' '); }
    add(...cls) {
      const s = new Set(this._list());
      cls.forEach((c) => { if (c) s.add(c); });
      this._save(Array.from(s));
    }
    remove(...cls) {
      const rm = new Set(cls);
      this._save(this._list().filter((c) => !rm.has(c)));
    }
    toggle(c, force) {
      const has = this.contains(c);
      const next = force === undefined ? !has : Boolean(force);
      if (next) this.add(c); else this.remove(c);
      return next;
    }
    contains(c) { return this._list().includes(c); }
  }

  class MockEl {
    constructor(tag) {
      this.tagName = String(tag || 'div').toLowerCase();
      this._className = '';
      this._id = '';
      this._text = '';
      this.children = [];
      this.parentNode = null;
      this.attrs = {};
      this.hidden = false;
      this.disabled = false;
      this.tabIndex = 0;
      this.listeners = {};
      this.offsetWidth = 120;
      this.offsetHeight = 140;
      this._rect = { left: 20, top: 20, width: 120, height: 36, right: 140, bottom: 56 };
      this.style = { setProperty: (k, v) => { this.style[k] = v; } };
      this.classList = new MockClassList(this);
    }
    get isConnected() {
      let cur = this;
      while (cur.parentNode) cur = cur.parentNode;
      return cur.tagName === 'document-root' || cur === body || cur === docEl;
    }
    get className() { return this._className; }
    set className(v) { this._className = String(v || ''); }
    get id() { return this._id; }
    set id(v) { this._id = String(v || ''); if (this._id) idMap.set(this._id, this); }
    get textContent() {
      if (this.children.length) return this._text + this.children.map((c) => c.textContent).join('');
      return this._text;
    }
    set textContent(v) { this._text = String(v == null ? '' : v); this.children = []; }
    set innerHTML(html) {
      this.children = [];
      this._text = '';
      const stack = [this];
      const tokRe = /<\/?([a-zA-Z0-9-]+)([^>]*)>|([^<]+)/g;
      let m;
      while ((m = tokRe.exec(String(html || ''))) !== null) {
        if (m[3]) {
          stack[stack.length - 1]._text += m[3];
        } else if (m[0].startsWith('</')) {
          if (stack.length > 1) stack.pop();
        } else {
          const el = new MockEl(m[1]);
          const attrStr = m[2] || '';
          const cm = /class="([^"]*)"/.exec(attrStr);
          if (cm) el.className = cm[1];
          const im = /id="([^"]*)"/.exec(attrStr);
          if (im) el.id = im[1];
          stack[stack.length - 1].appendChild(el);
          if (!attrStr.trim().endsWith('/') && !VoidTags.has(el.tagName)) stack.push(el);
        }
      }
    }
    appendChild(child) { child.parentNode = this; this.children.push(child); return child; }
    setAttribute(k, v) { this.attrs[k] = String(v); if (k === 'id') this.id = v; }
    getAttribute(k) { return Object.prototype.hasOwnProperty.call(this.attrs, k) ? this.attrs[k] : null; }
    removeAttribute(k) { delete this.attrs[k]; }
    addEventListener(type, fn) { if (!this.listeners[type]) this.listeners[type] = []; this.listeners[type].push(fn); }
    dispatchEvent(evt) {
      const ev = Object.assign({ preventDefault() {}, target: this }, evt || {});
      (this.listeners[ev.type] || []).forEach((fn) => fn(ev));
    }
    click() { this.dispatchEvent({ type: 'click', target: this }); }
    focus() { doc.activeElement = this; }
    scrollIntoView() {}
    getBoundingClientRect() { return this._rect; }
    matches(sel) {
      return String(sel).split(',').some((part) => {
        const s = part.trim();
        if (!s) return false;
        if (s.startsWith('#')) return this._id === s.slice(1);
        if (s.startsWith('.')) return this.classList.contains(s.slice(1));
        return this.tagName === s.toLowerCase();
      });
    }
    querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
    querySelectorAll(sel) {
      const out = [];
      const walk = (node) => {
        for (const ch of node.children) {
          if (ch.matches(sel)) out.push(ch);
          walk(ch);
        }
      };
      walk(this);
      return out;
    }
  }

  const docEl = new MockEl('document-root');
  const body = new MockEl('body');
  docEl.appendChild(body);
  const doc = {
    body,
    activeElement: body,
    readyState: 'complete',
    createElement: (tag) => new MockEl(tag),
    getElementById: (id) => idMap.get(id) || body.querySelector('#' + id),
    querySelector: (sel) => body.querySelector(sel),
    querySelectorAll: (sel) => body.querySelectorAll(sel),
    addEventListener: (t, fn) => { if (!listeners[t]) listeners[t] = []; listeners[t].push(fn); }
  };

  const win = {
    document: doc,
    innerWidth: 1280,
    innerHeight: 800,
    performance: { now: () => 1000 },
    requestAnimationFrame: () => 1,
    cancelAnimationFrame: () => {},
    matchMedia: () => ({ matches: true }),
    getComputedStyle: () => ({ display: 'block', visibility: 'visible', opacity: '1' }),
    addEventListener: (t, fn) => { if (!listeners[t]) listeners[t] = []; listeners[t].push(fn); },
    removeEventListener: (t, fn) => {
      if (!listeners[t]) return;
      listeners[t] = listeners[t].filter((f) => f !== fn);
    },
    dispatchWindowEvent: (t, ev) => { (listeners[t] || []).slice().forEach((fn) => fn(Object.assign({ preventDefault() {} }, ev))); },
    setTimeout,
    clearTimeout,
    console,
    Math,
    Number,
    String,
    Array,
    Boolean,
    Object
  };
  win.window = win;
  return { win, doc, body };
}

describe('Suite 73: User Guide Sprint 2 Integration, Line Caps & Lucian Interactive Gate', () => {
  it('73.1 Compiled user/index.html is < 180KB, 0 HTML comments, 0 onclick= on tour button, includes Lucian v3 & 5 guide scripts', () => {
    const htmlRel = 'frontend/user/index.html';
    expect(fs.existsSync(path.join(rootDir, htmlRel))).toBe(true);
    const bytes = fs.statSync(path.join(rootDir, htmlRel)).size;
    expect(bytes).toBeLessThan(180 * 1024);
    const html = readText(htmlRel);
    expect(html.includes('<!--')).toBe(false);
    expect(html.includes('id="btn-topbar-user-tour"')).toBe(true);
    expect(/id="btn-topbar-user-tour"[^>]*onclick=/i.test(html)).toBe(false);

    for (const key of ['lucian-tour-197', 'lucian-wizard-042', 'lucian-faq-044']) {
      expect(html.includes(key + '.css')).toBe(true);
      expect(html.includes(key + '.js')).toBe(true);
    }
    for (const mod of ['guide-sop-data.js', 'guide-progress-engine.js', 'guide-tour-runner.js', 'guide-print-a4.js', 'guide-ui-controller.js']) {
      expect(html.includes('/user/js/modules/guide/' + mod)).toBe(true);
    }
  });

  it('73.2 Fragment views/guide.html has 0 HTML comments, balanced divs, SOP/FAQ hosts, 4 legacy subtabs, and no deceptive cert wording', () => {
    const frag = readText('frontend/user/fragments/views/guide.html');
    expect(frag.includes('<!--')).toBe(false);
    const opens = (frag.match(/<div\b/gi) || []).length;
    const closes = (frag.match(/<\/div>/gi) || []).length;
    expect(opens).toBe(closes);
    for (const id of ['user-guide-sop-wizard', 'user-guide-faq-root', 'btn-user-start-tour', 'btn-user-print-a4', 'wiki-subtab-roles', 'wiki-subtab-advanced', 'wiki-subtab-guide', 'wiki-subtab-vietgap']) {
      expect(frag.includes(id)).toBe(true);
    }
    expect(DECEPTIVE_CERT_RE.test(frag)).toBe(false);
  });

  it('73.3 guide-ui-controller.js is <= 160 lines, 0 comments, 0 onclick=, and Suite 73 has 0 comments', () => {
    const ctrlRel = 'frontend/user/js/modules/guide/guide-ui-controller.js';
    const ctrlAbs = path.join(rootDir, ctrlRel);
    const src = readText(ctrlRel);
    const lines = src.split(/\r?\n/).length;
    expect(lines).toBeLessThanOrEqual(160);
    expect(src.includes('onclick=')).toBe(false);
    expect(scanZeroComments([ctrlAbs]).ok).toBe(true);
    expect(scanZeroComments([__filename]).ok).toBe(true);
  });

  it('73.4 LucianTour197 handles missing targets via onEmpty safely and closes active tour on Escape', () => {
    const { win, doc, body } = createDomSandbox();
    vm.runInNewContext(readText('frontend/assets/js/lucian/lucian-tour-197.js'), win);

    let emptyCalls = 0;
    win.LucianTour197.start([{ selector: '#missing-target', title: 'Missing', description: 'N/A' }], {
      onEmpty: () => { emptyCalls += 1; }
    });
    expect(emptyCalls).toBe(1);

    const btn = doc.createElement('button');
    btn.id = 'tour-anchor';
    body.appendChild(btn);

    let closed = 0;
    win.LucianTour197.start([{ selector: '#tour-anchor', title: 'Anchor', description: 'OK', badge: 'B1' }], {
      onClose: () => { closed += 1; }
    });
    const layer = body.querySelector('.u197-layer');
    expect(Boolean(layer)).toBe(true);
    expect(layer.classList.contains('is-tour')).toBe(true);

    win.dispatchWindowEvent('keydown', { key: 'Escape' });
    expect(closed).toBe(1);
    expect(layer.classList.contains('is-tour')).toBe(false);
  });

  it('73.5 LucianWizard042 and LucianFaq044 manage aria-current, aria-expanded, and CTA callbacks cleanly', () => {
    const { win, doc, body } = createDomSandbox();
    vm.runInNewContext(readText('frontend/assets/js/lucian/lucian-wizard-042.js'), win);
    vm.runInNewContext(readText('frontend/assets/js/lucian/lucian-faq-044.js'), win);

    const wizHost = doc.createElement('div');
    const faqHost = doc.createElement('div');
    body.appendChild(wizHost);
    body.appendChild(faqHost);

    let wizActionId = '';
    const steps = [
      { id: 's1', shortTitle: 'S1', title: 'Step 1', completed: true, ctaLabel: 'Go 1' },
      { id: 's2', shortTitle: 'S2', title: 'Step 2', completed: false, ctaLabel: 'Go 2' }
    ];
    win.LucianWizard042.mount(wizHost, steps, { onAction: (s) => { wizActionId = s.id; } });
    const dots = wizHost.querySelectorAll('.u042-dot');
    expect(dots.length).toBe(2);
    expect(dots[0].getAttribute('aria-current')).toBe('step');
    win.LucianWizard042.goTo(1);
    expect(dots[1].getAttribute('aria-current')).toBe('step');
    expect(dots[0].getAttribute('aria-current')).toBe(null);
    wizHost.querySelectorAll('.u042-cta')[1].click();
    expect(wizActionId).toBe('s2');

    let faqActionId = '';
    const faqs = [
      { id: 'f1', question: 'Q1?', answer: 'A1', actionLabel: 'Open 1' },
      { id: 'f2', question: 'Q2?', answer: 'A2', actionLabel: 'Open 2' }
    ];
    win.LucianFaq044.mount(faqHost, faqs, { onAction: (it) => { faqActionId = it.id; } });
    const qBtns = faqHost.querySelectorAll('.u044-q');
    expect(qBtns[0].getAttribute('aria-expanded')).toBe('true');
    expect(qBtns[1].getAttribute('aria-expanded')).toBe('false');
    qBtns[1].click();
    expect(qBtns[0].getAttribute('aria-expanded')).toBe('false');
    expect(qBtns[1].getAttribute('aria-expanded')).toBe('true');
    faqHost.querySelectorAll('.u044-cta')[1].click();
    expect(faqActionId).toBe('f2');
  });
});
