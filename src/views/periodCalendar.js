import { play } from '../sound.js';
/* العذر الشرعي — calendar sheet: pick start/end (Gregorian or Hijri), partial first/last day. */
import { ar, icon, esc, dateKey, addDays, patch, sheet, toast } from '../util.js';
import { store, savePeriod, deletePeriod } from '../store.js';
import { FARD } from '../prayers.js';

const WD = ['سبت', 'أحد', 'اتنين', 'تلات', 'أربع', 'خميس', 'جمعة'];
const parse = dk => new Date(dk + 'T12:00');
const hijriParts = d => {
  const o = {};
  for (const p of new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', { day: 'numeric', month: 'numeric', year: 'numeric' }).formatToParts(d)) o[p.type] = +p.value || p.value;
  return { d: +o.day, m: +o.month, y: parseInt(o.year, 10) };
};
const hMonthName = d => new Intl.DateTimeFormat('ar-EG-u-ca-islamic-umalqura', { month: 'long' }).format(d);
const gMonthName = d => new Intl.DateTimeFormat('ar-EG', { month: 'long' }).format(d);
const fmtDay = dk => new Intl.DateTimeFormat('ar-EG', { day: 'numeric', month: 'long' }).format(parse(dk));

function monthDays(mode, cursor) {
  const out = [];
  if (mode === 'g') {
    let d = new Date(cursor.getFullYear(), cursor.getMonth(), 1, 12);
    while (d.getMonth() === cursor.getMonth()) { out.push(d); d = addDays(d, 1); }
  } else {
    let d = new Date(cursor); d.setHours(12, 0, 0, 0);
    const m = hijriParts(d).m;
    while (hijriParts(addDays(d, -1)).m === m) d = addDays(d, -1);
    while (hijriParts(d).m === m) { out.push(d); d = addDays(d, 1); }
  }
  return out;
}

export function openPeriodCalendar(existing) {
  const me = store.me.id, todayK = dateKey();
  let mode = 'g';
  let cursor = existing ? parse(existing.start_date) : new Date();
  let draft = existing ? { ...existing } : { start_date: null, end_date: null, start_from: null, end_after: null };
  let error = '', busy = false, flash = '';
  let host;

  const others = () => store.periods.filter(p => p.user_id === me && p.id !== draft.id);
  const inOther = dk => others().find(p => p.start_date <= dk && (p.end_date || todayK) >= dk);

  const render = () => {
    const days = monthDays(mode, cursor);
    const lead = (days[0].getDay() + 1) % 7;
    const mid = days[Math.floor(days.length / 2)];
    const title = mode === 'g'
      ? `${gMonthName(mid)} ${ar(mid.getFullYear())}`
      : `${hMonthName(mid)} ${ar(hijriParts(mid).y)}`;
    const sub = mode === 'g'
      ? [...new Set(days.map(d => hMonthName(d)))].join(' – ') + ` ${ar(hijriParts(mid).y)}`
      : [...new Set(days.map(d => gMonthName(d)))].join(' – ') + ` ${ar(mid.getFullYear())}`;
    const s = draft.start_date, e = draft.end_date || (s ? todayK : null);
    const nextOk = days[days.length - 1] < new Date();

    const cells = days.map(d => {
      const dk = dateKey(d), h = hijriParts(d);
      const big = mode === 'g' ? d.getDate() : h.d, small = mode === 'g' ? h.d : d.getDate();
      const future = dk > todayK;
      const inDraft = s && dk >= s && dk <= e;
      const edge = dk === s || dk === draft.end_date;
      const other = !inDraft && inOther(dk);
      const ongoing = inDraft && !draft.end_date && dk !== s;
      const partial = (dk === s && draft.start_from && draft.start_from !== 'fajr') || (dk === draft.end_date && draft.end_after && draft.end_after !== 'isha');
      const cls = ['cal-day', future && 'off', inDraft && 'in', edge && 'edge', dk === s && 'first', dk === e && 'last', other && 'other', ongoing && 'ongoing', partial && 'partial', dk === todayK && 'today'].filter(Boolean).join(' ');
      return `<button class="${cls}" data-day="${dk}" ${future ? 'disabled' : ''} aria-label="${fmtDay(dk)}${inDraft ? '، عذر' : ''}"><span class="n">${ar(big)}</span><span class="s">${ar(small)}</span></button>`;
    }).join('');

    const hint = !s ? 'اضغطي على يوم البداية'
      : !draft.end_date ? 'اضغطي على يوم النهاية، أو احفظي لو لسه مستمرة'
      : 'تمام، تقدري تحفظي';

    const chipsRow = (which, label, val, def) => `
      <div class="field${flash === which ? ' flash' : ''}" data-row="${which}">
        <span style="font-size:13px">${label}</span>
        <div class="chips">${FARD.map(([k, n]) => `<button class="chip ${((val || def) === k) ? 'on' : ''}" data-${which}="${k}" style="height:34px;padding:0 12px;font-size:13px;${(val || def) === k ? 'background:var(--lilac);border-color:var(--lilac)' : ''}">${n}</button>`).join('')}</div>
      </div>`;

    patch(host, `
      <div style="display:flex;align-items:center;gap:10px">
        <h2 style="margin:0;font-size:22px;font-weight:800;flex:1;text-align:center;padding-right:44px">العذر الشرعي</h2>
        <button class="icon-btn" data-close aria-label="إغلاق" style="background:#fff;color:var(--lilac);flex:none">${icon('i-x', 20)}</button>
      </div>
      <div style="display:flex;flex-direction:column;gap:4px">
        <span style="font-size:15px;line-height:1.7">في أيام العذر الصلاة مش بتتحسب عليكي والسلسلة مش بتتقطع، والأذكار مستمرة عادي.</span>
        <span style="font-size:13px" class="muted">لو العذر بدأ أو خلص في نص اليوم، اضغطي ضغطة طويلة على يوم البداية أو النهاية واختاري الصلوات.</span>
      </div>
      <div class="tabs" role="tablist" style="--n:2;--i:${mode === 'g' ? 0 : 1};margin:0">
        <span class="ind" aria-hidden="true" style="background:var(--lilac)"></span>
        <button class="${mode === 'g' ? 'on' : ''}" data-mode="g" role="tab" aria-selected="${mode === 'g'}" style="display:flex;align-items:center;justify-content:center;gap:6px">${icon('i-calendar', 18)}ميلادي</button>
        <button class="${mode === 'h' ? 'on' : ''}" data-mode="h" role="tab" aria-selected="${mode === 'h'}" style="display:flex;align-items:center;justify-content:center;gap:6px">${icon('i-crescent', 18)}هجري</button>
      </div>
      <div class="card" style="padding:14px 10px;display:flex;flex-direction:column;gap:10px">
        <div style="display:flex;align-items:center;justify-content:space-between;padding:0 4px">
          <button class="icon-btn cal-nav" data-nav="-1" aria-label="الشهر اللي فات" style="transform:scaleX(-1)">${icon('i-chev', 20)}</button>
          <div data-key="m-${mode}-${title}" class="swap" style="display:flex;flex-direction:column;align-items:center">
            <span style="font-size:22px;font-weight:800;line-height:1.3">${title}</span>
            <span style="font-size:13px" class="muted">${sub}</span>
          </div>
          <button class="icon-btn cal-nav" data-nav="1" aria-label="الشهر الجاي" ${nextOk ? '' : 'disabled'}>${icon('i-chev', 20)}</button>
        </div>
        <div class="cal-grid" style="font-size:12px;font-weight:700;color:var(--muted);text-align:center">${WD.map(w => `<span>${w}</span>`).join('')}</div>
        <div class="cal-grid" data-key="g-${mode}-${title}">${'<span></span>'.repeat(lead)}${cells}</div>
      </div>
      ${s ? `<div class="card" style="padding:12px 14px;display:flex;flex-direction:column;gap:12px">
        ${chipsRow('from', `يوم البداية (${fmtDay(s)}): أول صلاة عليها عذر`, draft.start_from, 'fajr')}
        ${draft.end_date ? chipsRow('after', `يوم النهاية (${fmtDay(draft.end_date)}): آخر صلاة عليها عذر`, draft.end_after, 'isha') : ''}
      </div>` : ''}
      <div style="display:flex;align-items:center;justify-content:center;gap:8px;font-size:15px;color:var(--muted-2)">${icon('i-hand', 22)}<span>${hint}</span></div>
      ${error ? `<span class="err" role="alert" style="text-align:center">${esc(error)}</span>` : ''}
      <div style="display:flex;gap:8px">
        <button class="btn lilac" data-save ${!s || busy ? 'disabled' : ''} style="flex:1">${busy ? 'بنحفظ…' : 'احفظي'}</button>
        ${draft.id ? `<button class="btn danger" data-delete style="flex:none">${icon('i-trash', 18)}امسحي</button>` : ''}
      </div>`);
    flash = '';
  };

  const pick = dk => {
    error = '';
    const o = inOther(dk);
    if (o) { draft = { ...o }; render(); return; }   // edit that one instead
    if (draft.start_date && !draft.end_date && dk >= draft.start_date && draft.start_date !== dk) draft.end_date = dk;
    else if (draft.start_date && !draft.end_date && dk === draft.start_date) draft.end_date = dk;
    else draft = { id: draft.id, start_date: dk, end_date: null, start_from: null, end_after: null };
    navigator.vibrate?.(8);
    play('tick', draft.end_date ? 3 : 0);
    render();
  };

  sheet('<div data-cal style="display:flex;flex-direction:column;gap:14px"></div>', (el, close) => {
    host = el.querySelector('[data-cal]');
    render();
    let timer = null, longPressed = false;
    el.addEventListener('pointerdown', e => {
      const d = e.target.closest('[data-day]');
      if (!d) return;
      longPressed = false;
      timer = setTimeout(() => {
        const dk = d.dataset.day;
        if (dk !== draft.start_date && dk !== draft.end_date) return;
        longPressed = true; navigator.vibrate?.(20);
        flash = dk === draft.start_date ? 'from' : 'after'; render();
        host.querySelector(`[data-row="${dk === draft.start_date ? 'from' : 'after'}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 450);
    });
    const cancel = () => clearTimeout(timer);
    el.addEventListener('pointerup', cancel); el.addEventListener('pointerleave', cancel); el.addEventListener('pointercancel', cancel);
    el.addEventListener('contextmenu', e => { if (e.target.closest('[data-day]')) e.preventDefault(); });

    el.addEventListener('click', async e => {
      const d = e.target.closest('[data-day]');
      if (d) { if (longPressed) { longPressed = false; return; } return pick(d.dataset.day); }
      const m = e.target.closest('[data-mode]');
      if (m) { mode = m.dataset.mode; render(); return; }
      const n = e.target.closest('[data-nav]');
      if (n) {
        const days = monthDays(mode, cursor);
        cursor = +n.dataset.nav < 0 ? addDays(days[0], -1) : addDays(days[days.length - 1], 1);
        render(); return;
      }
      const f = e.target.closest('[data-from]');
      if (f) { draft.start_from = f.dataset.from === 'fajr' ? null : f.dataset.from; render(); return; }
      const a = e.target.closest('[data-after]');
      if (a) { draft.end_after = a.dataset.after === 'isha' ? null : a.dataset.after; render(); return; }
      if (e.target.closest('[data-delete]')) {
        await deletePeriod(draft.id).catch(() => {});
        close(); toast('اتمسحت'); return;
      }
      if (e.target.closest('[data-save]') && draft.start_date && !busy) {
        busy = true; render();
        const res = await savePeriod(draft).catch(() => ({ ok: false, error: 'حصلت مشكلة، جرّبي تاني' }));
        busy = false;
        if (res.ok) { play('chime'); close(); toast('اتسجّلت، ربنا يتقبّل منك'); } else { error = res.error; render(); }
      }
    });
  });
}
