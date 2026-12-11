import { url } from '../base.js';
import { play } from '../sound.js';
import { ar, icon, esc, dateKey, patch, sheet, toast, g, days } from '../util.js';
import { SETS, minutes, loadCounts, saveCounts, MUSHAF_PAGES, juzOf } from '../adhkar.js';
import { today } from '../prayers.js';
import { store, markDhikr, addWirdPages, setWird } from '../store.js';
import { tabs } from './nav.js';

/** Morning from fajr until asr, evening after. */
export function currentSet(now = new Date()) {
  const { at } = today(now);
  return now >= at.fajr && now < at.asr ? 'morning' : 'evening';
}

const TABS = [['morning', 'الصباح'], ['evening', 'المساء'], ['crowns', 'التيجان'], ['wird', 'الورد']];
let tab = null;

export function adhkar(el, go) {
  const q = new URLSearchParams(location.search).get('tab');
  tab = TABS.some(([k]) => k === q) ? q : tab || currentSet();
  const dk = dateKey();
  let counts = loadCounts(dk);
  let bump = -1;

  const partnerLine = () => {
    const p = store.partner;
    if (!p) return '';
    const st = [['morning', 'الصباح'], ['evening', 'المساء'], ['crowns', 'التيجان'], ['wird', 'الورد']]
      .map(([k, l]) => {
        const on = store.dhikrDone(p.id, dk, k);
        return `<span class="pill" style="height:24px;background:${on ? 'var(--cream)' : '#fff'};color:${on ? 'var(--orange-text)' : 'var(--muted)'};border:1px solid ${on ? 'var(--cream-line)' : 'var(--line)'}">${on ? icon('i-check', 12) : ''}${l}</span>`;
      }).join('');
    return `<div class="rise" style="--i:1;display:flex;align-items:center;gap:6px;flex-wrap:wrap;font-size:12px;font-weight:700;color:var(--orange-text)">${esc(p.name)}:${st}</div>`;
  };

  /* ---------- a set of adhkar ---------- */
  const setView = () => {
    const set = SETS[tab], c = counts[tab] || [];
    const doneN = set.items.filter((it, i) => (c[i] || 0) >= it.n).length;
    const all = doneN === set.items.length;
    const pct = Math.round((doneN / set.items.length) * 100);
    return `
      <div class="progress-strip">
        <div style="display:flex;justify-content:space-between;font-size:13px;font-weight:700"><span>${ar(doneN)} من ${ar(set.items.length)}</span><span class="muted">${all ? 'تقبّل الله' : `حوالي ${ar(minutes(set.items))} دقايق`}</span></div>
        <div style="height:8px;background:var(--line);border-radius:4px;overflow:hidden"><div style="width:${pct}%;height:8px;background:var(--primary);border-radius:4px;transition:width .5s var(--ease-out)"></div></div>
      </div>
      ${all ? `<div class="celebrate" data-key="done-${tab}">
        <span style="width:48px;height:48px;border-radius:24px;background:var(--primary);display:flex;align-items:center;justify-content:center;flex:none">${icon('i-check', 26, '#fff')}</span>
        <div style="flex:1;display:flex;flex-direction:column"><span style="font-size:18px;font-weight:800">خلصت ${set.title}</span><span style="font-size:13px;color:var(--on-deep-muted)">تقبّل الله منك، ومتنساش تدعي ل${esc(store.partner?.name || 'صاحبك')}</span></div>
      </div>` : ''}
      ${set.items.map((it, i) => {
        const n = c[i] || 0, done = n >= it.n, C = 2 * Math.PI * 20;
        return `<div class="dhikr rise ${done ? 'done' : ''}" style="--i:${Math.min(i + 2, 10)}" data-i="${i}" role="button" tabindex="0" aria-label="${esc(it.title || 'ذكر')} ${ar(n)} من ${ar(it.n)}">
          ${it.title ? `<span class="ttl">${it.title}</span>` : ''}
          <div class="txt">${it.t}</div>
          <div class="foot">
            <span class="note">${it.note || (it.n > 1 ? `${ar(it.n)} مرات` : 'مرة واحدة')}</span>
            <span class="counter">
              <svg width="48" height="48" viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="20" fill="none" stroke="var(--line)" stroke-width="4"/><circle class="ring" cx="24" cy="24" r="20" fill="none" stroke="var(--primary)" stroke-width="4" stroke-linecap="round" stroke-dasharray="${(C * Math.min(1, n / it.n)).toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 24 24)"/></svg>
              ${done ? icon('i-check', 20, 'var(--primary)') : `<b data-key="b${i}-${n}" class="${bump === i ? 'bump' : ''}">${it.n > 1 ? ar(it.n - n) : ar(1)}</b>`}
            </span>
          </div>
        </div>`;
      }).join('')}
      <button class="btn ghost" data-reset style="background:transparent;border:none;color:var(--muted);font-size:14px">${icon('i-refresh', 16)}ابدأ من الأول</button>`;
  };

  /* ---------- the Quran wird ---------- */
  const wirdView = () => {
    const w = store.wird, t = store.wirdToday(dk), goal = w.goal_pages;
    const pct = Math.min(1, t / goal), R = 52, C = 2 * Math.PI * R;
    const left = MUSHAF_PAGES - w.page + 1;
    const streak = store.wirdStreak();
    return `
      <div class="card rise" style="--i:2;padding:18px;display:flex;flex-direction:column;align-items:center;gap:14px">
        <div style="position:relative;width:132px;height:132px">
          <svg width="132" height="132" viewBox="0 0 132 132" aria-hidden="true"><circle cx="66" cy="66" r="${R}" fill="none" stroke="var(--line)" stroke-width="10"/>
            <circle class="ring-fill" cx="66" cy="66" r="${R}" fill="none" stroke="var(--primary)" stroke-width="10" stroke-linecap="round" stroke-dasharray="${Math.max(0.01, C * pct).toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 66 66)"/></svg>
          <div style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;line-height:1.2">
            <b data-key="w-${t}" class="${bump === 'w' ? 'bump' : ''}" style="font-size:34px;font-weight:800;color:var(--primary);display:inline-block;${bump === 'w' ? 'animation:pop .3s var(--spring)' : ''}">${ar(t)}</b>
            <span style="font-size:12px;font-weight:700" class="muted">من ${ar(goal)} ${goal > 2 && goal < 11 ? 'صفحات' : 'صفحة'}</span>
          </div>
        </div>
        <span style="font-size:15px;font-weight:800;color:${t >= goal ? 'var(--primary)' : 'var(--ink)'}">${t >= goal ? 'خلصت وردك النهارده، تقبّل الله' : 'قريت كام صفحة؟'}</span>
        <div style="display:flex;gap:8px;width:100%">
          ${[1, 2, 5, 10].map(n => `<button class="step-btn" data-pages="${n}" aria-label="قريت ${ar(n)}">+${ar(n)}</button>`).join('')}
          <button class="step-btn minus" data-pages="-1" aria-label="شيل صفحة">−١</button>
        </div>
      </div>
      <div class="card rise" style="--i:3;padding:14px 16px;display:flex;flex-direction:column;gap:10px">
        <div style="display:flex;justify-content:space-between;align-items:center">
          <h2 class="h2">الختمة ${w.khatmat ? `رقم ${ar(w.khatmat + 1)}` : ''}</h2>
          <span class="pill" style="background:var(--mint);color:var(--primary)">الجزء ${ar(juzOf(w.page))} · صفحة ${ar(w.page)}</span>
        </div>
        <div style="height:10px;background:var(--line);border-radius:5px;overflow:hidden"><div class="bar-fill" style="width:${((w.page - 1) / MUSHAF_PAGES * 100).toFixed(1)}%;height:10px;background:var(--primary);border-radius:5px"></div></div>
        <span style="font-size:13px" class="muted">فاضل ${ar(left)} صفحة · بوردك ده هتختم بعد حوالي ${days(Math.ceil(left / goal))}</span>
      </div>
      <div class="rise" style="--i:4;display:grid;grid-template-columns:1fr 1fr;gap:8px">
        <div class="stat"><span style="width:32px;height:32px;border-radius:16px;background:var(--cream);display:flex;align-items:center;justify-content:center;color:var(--orange-2)">${icon('i-flame', 18)}</span><span class="lbl">أيام ورا بعض</span><span class="val">${streak ? days(streak) : ar(0)}</span></div>
        <div class="stat"><span style="width:32px;height:32px;border-radius:16px;background:var(--mint);display:flex;align-items:center;justify-content:center;color:var(--primary)">${icon('i-check', 16)}</span><span class="lbl">ختمات</span><span class="val">${ar(w.khatmat || 0)}</span></div>
      </div>
      <button class="btn ghost rise" data-wird-settings style="--i:5">عدّل الورد أو مكانك في المصحف</button>`;
  };

  const render = () => {
    const isNight = tab === 'evening';
    patch(el, `
    <div class="screen enter">
      <div class="scroll" data-scroll style="padding:calc(20px + var(--safe-t)) 16px calc(32px + var(--safe-b));display:flex;flex-direction:column;gap:12px">
        <div class="hdr-in" style="display:flex;justify-content:space-between;align-items:center">
          <div>
            <h1 style="margin:0;font-size:26px;font-weight:800;display:flex;align-items:center;gap:8px;line-height:1.4">${icon(tab === 'wird' ? 'i-book' : isNight ? 'i-crescent' : 'i-sun', 24, tab === 'wird' ? 'var(--primary-dark)' : isNight ? 'var(--lilac)' : 'var(--gold)')}${tab === 'wird' ? 'وردك' : 'الأذكار'}</h1>
            <span style="font-size:13px" class="muted">${tab === 'wird' ? 'شوية كل يوم، وتختم' : `${g('دوس', 'دوسي', store.female)} على الذكر عشان يتعدّ`}</span>
          </div>
          <button class="icon-btn" data-back aria-label="رجوع" style="box-shadow:0 1px 3px rgba(10,59,46,.08)">${icon('i-chev', 20)}</button>
        </div>
        ${partnerLine()}
        ${tabs(TABS, tab, 'margin:0')}
        <div data-key="tab-${tab}" style="display:flex;flex-direction:column;gap:10px">${tab === 'wird' ? wirdView() : setView()}</div>
      </div>
    </div>`);
    bump = -1;
  };

  const tap = async card => {
    const i = +card.dataset.i, it = SETS[tab].items[i];
    const c = (counts[tab] ||= []);
    if ((c[i] || 0) >= it.n) { c[i] = 0; save(); render(); return; }   // tap a finished one → redo it
    c[i] = (c[i] || 0) + 1;
    navigator.vibrate?.(c[i] >= it.n ? [12, 40, 18] : 8);
    if (c[i] < it.n) play('tick', c[i]);
    bump = i;
    save(); render();
    if (c[i] >= it.n) {
      const all = SETS[tab].items.every((x, j) => (c[j] || 0) >= x.n);
      if (all) {
        el.querySelector('[data-scroll]').scrollTo({ top: 0, behavior: 'smooth' });
        play('success');
        markDhikr(tab, true).catch(() => {});
      } else {
        play('chime');
        // glide to the next unfinished one
        const next = [...el.querySelectorAll('.dhikr')].find((n, j) => j > i && !n.classList.contains('done'))
          || el.querySelector('.dhikr:not(.done)');
        setTimeout(() => next?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 220);
      }
    }
  };
  const save = () => saveCounts(dk, counts);

  el.onclick = async e => {
    if (e.target.closest('[data-back]')) { history.length > 1 ? history.back() : go('/'); return; }
    const t = e.target.closest('[data-tab]');
    if (t && t.dataset.tab !== tab) { play('tap'); tab = t.dataset.tab; history.replaceState(null, '', url(`/adhkar?tab=${tab}`)); render(); el.querySelector('[data-scroll]').scrollTo({ top: 0 }); return; }
    const card = e.target.closest('.dhikr');
    if (card) {
      const r = card.getBoundingClientRect();
      card.style.setProperty('--x', `${e.clientX - r.left}px`); card.style.setProperty('--y', `${e.clientY - r.top}px`);
      card.classList.remove('tap'); void card.offsetWidth; card.classList.add('tap');
      return tap(card);
    }
    if (e.target.closest('[data-reset]')) {
      counts[tab] = []; save(); render();
      markDhikr(tab, false).catch(() => {});
      el.querySelector('[data-scroll]').scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    const pg = e.target.closest('[data-pages]');
    if (pg) {
      bump = 'w';
      const before = store.wirdToday(dk) >= store.wird.goal_pages;
      const { khatma } = await addWirdPages(+pg.dataset.pages).catch(() => ({}));
      navigator.vibrate?.(8);
      if (khatma) { play('fanfare'); toast('مبروك الختمة! ربنا يتقبّل', 4000); }
      else if (!before && store.wirdToday(dk) >= store.wird.goal_pages) { play('success'); toast('خلصت وردك، تقبّل الله'); }
      else play(+pg.dataset.pages > 0 ? 'page' : 'undo');
      return;
    }
    if (e.target.closest('[data-wird-settings]')) wirdSheet();
  };
  el.onkeydown = e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.classList.contains('dhikr')) { e.preventDefault(); tap(e.target); } };

  render();
  const off = store.onChange(render);
  return () => { off(); el.onclick = el.onkeydown = null; };
}

function wirdSheet() {
  let goal = store.wird.goal_pages;
  const GOALS = [[1, 'صفحة'], [2, 'صفحتين'], [5, '٥ صفحات'], [10, 'نص جزء'], [20, 'جزء']];
  sheet(`
    <h2 style="margin:0;font-size:20px;font-weight:800">وردك اليومي</h2>
    <div class="field"><span>كل يوم قد إيه؟</span><div class="chips">${GOALS.map(([n, l]) => `<button class="chip ${n === goal ? 'on' : ''}" data-goal="${n}">${l}</button>`).join('')}</div></div>
    <label class="field"><span>انت واقف عند صفحة كام؟</span><input class="input" name="page" type="number" inputmode="numeric" min="1" max="604" value="${store.wird.page}" style="padding:0 14px;direction:ltr;text-align:right"></label>
    <span style="font-size:12px" class="muted">مصحف المدينة (٦٠٤ صفحة)</span>
    <button class="btn-primary" data-save>احفظ</button>`,
  (el, close) => el.addEventListener('click', async e => {
    const gb = e.target.closest('[data-goal]');
    if (gb) { goal = +gb.dataset.goal; el.querySelectorAll('[data-goal]').forEach(b => b.classList.toggle('on', b === gb)); }
    if (e.target.closest('[data-save]')) {
      const page = Math.max(1, Math.min(604, parseInt(el.querySelector('[name=page]').value, 10) || 1));
      close();
      await setWird({ goal_pages: goal, page }).catch(() => toast('حصلت مشكلة'));
      await markDhikr('wird', store.wirdToday(dateKey()) >= goal).catch(() => {});
    }
  }));
}
