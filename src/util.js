export const ar = n => String(n).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);

export const icon = (id, size, color) =>
  `<svg width="${size}" height="${size}" style="color:${color || 'currentColor'}" aria-hidden="true"><use href="#${id}"/></svg>`;

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const initial = name => (String(name || '').trim()[0] || '؟');

/** Local calendar date as YYYY-MM-DD. */
export const dateKey = (d = new Date()) => {
  const y = d.getFullYear(), m = String(d.getMonth() + 1).padStart(2, '0'), dd = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${dd}`;
};
export const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };

/** "٥:١٥ ص" */
export const fmtTime = d => {
  const h = d.getHours(), m = d.getMinutes();
  return ar(`${h % 12 || 12}:${String(m).padStart(2, '0')}`) + (h < 12 ? ' ص' : ' م');
};

/** "٤٥ دقيقة" / "١ س ٢٠ د" */
export const fmtLeft = ms => {
  const mins = Math.max(0, Math.ceil(ms / 60000));
  if (mins < 60) return `${ar(mins)} دقيقة`;
  const h = Math.floor(mins / 60), m = mins % 60;
  return m ? `${ar(h)} س ${ar(m)} د` : `${ar(h)} ساعة`;
};

let toastTimer;
export function toast(text, ms = 2600) {
  const t = document.getElementById('toast');
  t.querySelector('span').textContent = text;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), ms);
}

export const skyline = (fill, style = '') =>
  `<svg class="skyline" style="${style}" preserveAspectRatio="xMidYMax meet" fill="${fill}" aria-hidden="true"><use href="#skyline"/></svg>`;
export const moon = (style = '') =>
  `<svg class="skyline moon-float" style="${style}" preserveAspectRatio="xMidYMax meet" fill="var(--moon)" aria-hidden="true"><use href="#moon"/></svg>`;

/* ---------- DOM morphing: re-render without recreating nodes, so CSS transitions play ---------- */
function morph(from, to) {
  if (from.nodeType !== to.nodeType || from.nodeName !== to.nodeName ||
      (from.nodeType === 1 && from.getAttribute('data-key') !== to.getAttribute('data-key'))) {
    from.replaceWith(to);
    return;
  }
  if (from.nodeType !== 1) { if (from.nodeValue !== to.nodeValue) from.nodeValue = to.nodeValue; return; }
  for (const a of [...from.attributes]) if (!to.hasAttribute(a.name)) from.removeAttribute(a.name);
  for (const a of [...to.attributes]) if (from.getAttribute(a.name) !== a.value) from.setAttribute(a.name, a.value);
  if (from.tagName === 'INPUT' && from !== document.activeElement && from.value !== to.value) from.value = to.value;
  morphChildren(from, to);
}
function morphChildren(from, to) {
  const f = [...from.childNodes], t = [...to.childNodes];
  t.forEach((n, i) => (i < f.length ? morph(f[i], n) : from.appendChild(n)));
  for (let i = t.length; i < f.length; i++) f[i].remove();
}
/** Render `html` into `el`, morphing what's already there. */
export function patch(el, html) {
  const tpl = document.createElement('template');
  tpl.innerHTML = html.trim();
  if (!el.firstChild) { el.appendChild(tpl.content); return true; }
  const wrap = document.createElement('div');
  wrap.appendChild(tpl.content);
  morphChildren(el, wrap);
  return false;
}

/** Count numbers up from 0 on first paint: <span data-count="23">٢٣</span> */
export function countUp(root) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  root.querySelectorAll('[data-count]').forEach(el => {
    const to = +el.dataset.count, suffix = el.dataset.suffix || '';
    if (!(to > 0)) return;
    const t0 = performance.now(), dur = Math.min(1100, 500 + to * 12);
    const step = t => {
      const p = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - p, 3);
      el.textContent = ar(Math.round(to * e)) + suffix;
      if (p < 1) requestAnimationFrame(step);
    };
    el.textContent = ar(0) + suffix;
    requestAnimationFrame(step);
  });
}

/** Bottom sheet. Returns { el, close }. `bind(el, close)` wires up the content. */
export function sheet(html, bind) {
  const bg = document.createElement('div'); bg.className = 'sheet-bg';
  const sh = document.createElement('div'); sh.className = 'sheet'; sh.setAttribute('role', 'dialog'); sh.setAttribute('aria-modal', 'true');
  sh.innerHTML = `<div class="grab"></div>${html}`;
  document.body.append(bg, sh);
  requestAnimationFrame(() => requestAnimationFrame(() => { bg.classList.add('open'); sh.classList.add('open'); }));
  let closed = false;
  const close = () => {
    if (closed) return; closed = true;
    bg.classList.remove('open'); sh.classList.remove('open');
    setTimeout(() => { bg.remove(); sh.remove(); }, 450);
  };
  bg.onclick = close;
  sh.addEventListener('click', e => { if (e.target.closest('[data-close]')) close(); });
  bind?.(sh, close);
  setTimeout(() => sh.querySelector('input, textarea')?.focus(), 350);
  return { el: sh, close };
}

/** Gendered wording: g('صاحبي', 'صاحبتي', isFemale) */
export const g = (m, f, female) => (female ? f : m);

/** "يوم / يومين / ٣ أيام / ١٥ يوم" */
export const days = n => n === 1 ? 'يوم' : n === 2 ? 'يومين' : ar(n) + (n >= 3 && n <= 10 ? ' أيام' : ' يوم');
