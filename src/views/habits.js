import { url } from '../base.js';
import { play } from '../sound.js';
import { ar, icon, esc, initial, dateKey, addDays, patch, countUp, sheet, toast, g, days } from '../util.js';
import {
  store, MILESTONES, addHabit, relapseHabit, deleteHabit, startPeriod, endPeriod, setProfile,
  addSadaqa, toggleSadaqa, deleteSadaqa, updateSadaqa, updateHabit,
} from '../store.js';
import { nav, tabs } from './nav.js';
import { openPeriodCalendar } from './periodCalendar.js';

let tab = 'quit';

/* ---------- wording ---------- */
const plural = (n, [one, two, few, many]) => n === 1 ? one : n === 2 ? two : ar(n) + ' ' + (n >= 3 && n <= 10 ? few : many);
const UNIT = {
  daily: ['يوم', 'يومين', 'أيام', 'يوم'],
  weekly: ['أسبوع', 'أسبوعين', 'أسابيع', 'أسبوع'],
  monthly: ['شهر', 'شهرين', 'شهور', 'شهر'],
};
const FREQ = [['daily', 'يومية'], ['weekly', 'أسبوعية'], ['monthly', 'شهرية']];
const FREQ_NOW = { daily: 'النهارده', weekly: 'الأسبوع ده', monthly: 'الشهر ده' };
const fmtDay = d => new Intl.DateTimeFormat('ar-EG', { day: 'numeric', month: 'long' }).format(new Date(d + 'T12:00'));
const dayDiff = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400e3);
const norm = s => s.trim().replace(/^ال/, '').replace(/\s+/g, ' ');

/* ---------- the day-counter ring ---------- */
function ring(daysN, color, track, size = 76) {
  const next = MILESTONES.find(m => m > daysN) || daysN + 1;
  const prev = [...MILESTONES].reverse().find(m => m <= daysN) || 0;
  const pct = (daysN - prev) / (next - prev);
  const r = 31, C = 2 * Math.PI * r;
  return { next, svg: `
    <div style="position:relative;width:${size}px;height:${size}px;flex:none">
      <svg width="${size}" height="${size}" viewBox="0 0 76 76" aria-hidden="true">
        <circle cx="38" cy="38" r="${r}" fill="none" stroke="${track}" stroke-width="7"/>
        <circle class="ring-fill" cx="38" cy="38" r="${r}" fill="none" stroke="${color}" stroke-width="7" stroke-linecap="round"
          stroke-dasharray="${Math.max(0.01, C * pct).toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 38 38)"/>
      </svg>
      <div style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;line-height:1">
        <span data-count="${daysN}" style="font-size:24px;font-weight:800;color:${color}">${ar(daysN)}</span>
        <span style="font-size:11px;font-weight:700;color:var(--muted);margin-top:2px">${daysN === 1 ? 'يوم' : daysN === 2 ? 'يومين' : daysN >= 3 && daysN <= 10 ? 'أيام' : 'يوم'}</span>
      </div>
    </div>` };
}

/* ---------- tab: quitting ---------- */
function quitTab() {
  const mine = store.myHabits(), his = store.partnerHabits();
  const p = store.partner, pName = p?.name || g('صاحبك', 'صاحبتك', store.female), pF = store.partnerFemale;
  // Same habit on both sides → a shared "together" counter (the shorter of the two).
  const together = mine.map(h => [h, his.find(x => norm(x.name) === norm(h.name))]).filter(([, x]) => x);
  let i = 1;

  const habitCard = (h, own) => {
    const d = store.habitDays(h);
    const { next, svg } = ring(d, own ? 'var(--primary)' : 'var(--orange-2)', own ? 'var(--line)' : '#F6E8DA');
    return `<div class="card rise" style="--i:${i++};padding:14px;display:flex;flex-direction:column;gap:12px">
      <div style="display:flex;align-items:center;gap:14px">
        ${svg}
        <div style="flex:1;min-width:0;display:flex;flex-direction:column;gap:2px">
          <span style="font-size:13px" class="muted">${own ? g('بقالك', 'بقالك', 0) : `${esc(pName)} ${g('بقاله', 'بقالها', pF)}`} ${days(d)} من غير</span>
          <span style="font-size:19px;font-weight:800;line-height:1.35;color:${own ? 'var(--ink)' : 'var(--orange-text)'}">${esc(h.name)}</span>
          <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:4px">
            <span class="pill" style="background:${own ? 'var(--mint)' : 'var(--cream)'};color:${own ? 'var(--primary)' : 'var(--orange-text)'}">الهدف الجاي: ${days(next)}</span>
            ${(h.best_days || 0) > d ? `<span class="pill" style="background:var(--bg);color:var(--muted-2)">أحسن رقم: ${days(h.best_days)}</span>` : ''}
          </div>
        </div>
      </div>
      ${own ? `<div style="display:flex;gap:8px;align-items:center">
        <button class="btn ghost" data-relapse="${h.id}" style="flex:1;height:44px;font-size:14px">${icon('i-refresh', 18)}رجعت تاني</button>
        <span class="pill" style="background:var(--bg);color:var(--muted);height:44px;border-radius:14px">${h.shared && p ? `${esc(pName)} ${g('شايفه', 'شايفاه', pF)}` : 'خاص بيك'}</span>
        <button class="icon-btn" data-edit-habit="${h.id}" aria-label="عدّل ${esc(h.name)}" style="background:var(--bg);color:var(--muted)">${icon('i-pen', 18)}</button>
      </div>` : ''}
    </div>`;
  };

  return `
    ${together.map(([a, b]) => {
      const d = Math.min(store.habitDays(a), store.habitDays(b));
      return `<div class="rise" style="--i:${i++};position:relative;overflow:hidden;background:var(--deep);border-radius:20px;padding:16px 18px;color:#fff;display:flex;align-items:center;gap:14px;box-shadow:var(--shadow-float)">
        <div style="display:flex;flex:none">
          <span style="width:44px;height:44px;border-radius:22px;background:var(--primary);border:3px solid var(--deep);display:flex;align-items:center;justify-content:center;font-weight:800">${esc(initial(store.me.name))}</span>
          <span style="width:44px;height:44px;border-radius:22px;background:var(--gold);border:3px solid var(--deep);color:#5A2E06;display:flex;align-items:center;justify-content:center;font-weight:800;margin-right:-14px">${esc(initial(pName))}</span>
        </div>
        <div style="flex:1;display:flex;flex-direction:column">
          <span style="font-size:13px;color:var(--on-deep-muted)">انتوا الاتنين من غير ${esc(a.name)}</span>
          <span style="font-size:15px;font-weight:700;color:var(--on-deep)">بقالكم سوا</span>
        </div>
        <div style="text-align:center;flex:none"><div class="big-num" data-count="${d}" style="color:#fff">${ar(d)}</div><span style="font-size:12px;color:var(--on-deep-muted);font-weight:700">${d >= 3 && d <= 10 ? 'أيام' : d === 2 ? 'يومين' : 'يوم'}</span></div>
      </div>`;
    }).join('')}
    ${mine.length ? mine.map(h => habitCard(h, true)).join('') : `
      <div class="card rise" style="--i:${i++};padding:20px;display:flex;flex-direction:column;align-items:center;text-align:center;gap:6px">
        <span style="width:52px;height:52px;border-radius:26px;background:var(--mint);color:var(--primary);display:flex;align-items:center;justify-content:center">${icon('i-target', 26)}</span>
        <span style="font-size:16px;font-weight:800">${g('عايز', 'عايزة', store.female)} ${g('تبطّل', 'تبطّلي', store.female)} حاجة؟</span>
        <span style="font-size:13px" class="muted">ابدأ عداد، وكل يوم بيعدّي هيبقى قدامك${p ? ` وقدام ${esc(pName)}` : ''}</span>
      </div>`}
    <button class="btn ghost rise" data-add="habit" style="--i:${i++};border:2px dashed var(--line-2);background:transparent;color:var(--primary-dark)">${icon('i-plus', 18)}ضيف عادة ${g('عايز', 'عايزة', store.female)} ${g('تبطّلها', 'تبطّليها', store.female)}</button>
    ${his.length ? `<h2 class="h2 rise" style="--i:${i++};margin-top:6px">${esc(pName)} ${g('بيحارب', 'بتحارب', pF)}</h2>${his.map(h => habitCard(h, false)).join('')}` : ''}`;
}

/* ---------- tab: sadaqa ---------- */
function sadaqaTab() {
  let i = 1;
  return `
    <div class="rise" style="--i:${i++};background:var(--cream);border:1px solid var(--cream-line);border-radius:18px;padding:14px 16px;display:flex;align-items:center;gap:12px">
      <span style="width:40px;height:40px;border-radius:20px;background:#fff;color:var(--orange-icon);display:flex;align-items:center;justify-content:center;flex:none">${icon('i-heart', 22)}</span>
      <div style="display:flex;flex-direction:column"><span style="font-size:15px;font-weight:800;color:var(--orange-text)">«ما نقصت صدقة من مال»</span><span style="font-size:12px;color:#5A3B1E">صدقتك الثابتة بينك وبين ربنا، الأسامي والمبالغ محدش شايفها</span></div>
    </div>
    ${store.partner ? `<div class="card rise" style="--i:${i++};display:flex;align-items:center;gap:12px;padding:12px 14px">
      <div style="flex:1;display:flex;flex-direction:column"><span style="font-size:15px;font-weight:700">تتحسب في المنافسة</span><span style="font-size:12px" class="muted">${esc(store.partner.name)} ${g('هيشوف', 'هتشوف', store.partnerFemale)} عدد المرات بس</span></div>
      <button class="switch" role="switch" data-share-sadaqa aria-checked="${!!store.me.share_sadaqa}" aria-label="احسب الصدقة في المنافسة"><span></span></button>
    </div>` : ''}
    ${store.sadaqat.map(s => {
      const done = store.sadaqaDone(s), streak = store.sadaqaStreak(s), total = store.sadaqaTotal(s);
      return `<div class="card rise" style="--i:${i++};padding:14px;display:flex;align-items:center;gap:12px">
        <button class="check-big ${done ? 'done' : ''}" data-sadaqa="${s.id}" aria-pressed="${done}" aria-label="${done ? 'إلغاء: ' : ''}اتصدقت ${FREQ_NOW[s.frequency]}">${done ? icon('i-check', 24, '#fff') : ''}</button>
        <div style="flex:1;min-width:0;display:flex;flex-direction:column;gap:2px">
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
            <span style="font-size:16px;font-weight:800">${esc(s.title)}</span>
            <span class="pill" style="height:22px;background:var(--mint);color:var(--primary)">${FREQ.find(([k]) => k === s.frequency)[1]}</span>
            ${s.amount ? `<span class="pill" style="height:22px;background:var(--bg);color:var(--muted-2)">${ar(s.amount)} جنيه</span>` : ''}
          </div>
          <span style="font-size:13px;font-weight:600;color:${done ? 'var(--primary)' : 'var(--muted)'}">${done ? `اتصدقت ${FREQ_NOW[s.frequency]}، تقبّل الله` : `لسه ${FREQ_NOW[s.frequency]}`}</span>
          <span style="font-size:12px;display:flex;align-items:center;gap:4px" class="muted">${streak ? `${icon('i-flame', 13, 'var(--orange-2)')}${plural(streak, UNIT[s.frequency])} ورا بعض · ` : ''}${total ? `${ar(total)} مرة لحد دلوقتي` : 'لسه مبدأتش'}</span>
        </div>
        <button class="icon-btn" data-edit-sadaqa="${s.id}" aria-label="عدّل ${esc(s.title)}" style="background:var(--bg);color:var(--muted);flex:none">${icon('i-pen', 18)}</button>
      </div>`;
    }).join('')}
    <button class="btn ghost rise" data-add="sadaqa" style="--i:${i++};border:2px dashed var(--line-2);background:transparent;color:var(--primary-dark)">${icon('i-plus', 18)}ضيف صدقة ثابتة</button>`;
}

/* ---------- tab: period (women only) ---------- */
function periodTab() {
  const me = store.me, dk = dateKey();
  const active = store.activePeriod(me.id);
  const past = store.periods.filter(p => p.user_id === me.id && p.end_date).sort((a, b) => b.start_date.localeCompare(a.start_date));
  const lens = past.map(p => dayDiff(p.start_date, p.end_date) + 1);
  const avgLen = lens.length ? Math.round(lens.reduce((a, b) => a + b, 0) / lens.length) : 0;
  const starts = [...(active ? [active] : []), ...past].map(p => p.start_date).sort();
  const gaps = starts.slice(1).map((s, j) => dayDiff(starts[j], s)).filter(x => x > 15 && x < 60);
  const avgCycle = gaps.length ? Math.round(gaps.reduce((a, b) => a + b, 0) / gaps.length) : 0;
  const nextStart = avgCycle && !active ? dateKey(addDays(new Date(starts[starts.length - 1] + 'T12:00'), avgCycle)) : null;
  const pF = store.partnerFemale, pName = store.partner?.name;
  let i = 1;

  return `
    <div class="rise" style="--i:${i++};position:relative;overflow:hidden;background:var(--lilac-bg);border:1px solid var(--lilac-line);border-radius:20px;padding:18px;display:flex;flex-direction:column;gap:14px">
      <div style="display:flex;align-items:center;gap:12px">
        <span style="width:48px;height:48px;border-radius:24px;background:#fff;color:var(--lilac);display:flex;align-items:center;justify-content:center;flex:none">${icon('i-crescent', 26)}</span>
        ${active ? `<div style="flex:1;display:flex;flex-direction:column">
            <span style="font-size:13px;color:#5B4A73">انتي في فترة العذر من ${fmtDay(active.start_date)}</span>
            <span style="font-size:22px;font-weight:800;color:var(--lilac);line-height:1.4">اليوم ${ar(dayDiff(active.start_date, dk) + 1)}</span>
          </div>` : `<div style="flex:1;display:flex;flex-direction:column">
            <span style="font-size:17px;font-weight:800;color:var(--lilac)">بدأت الدورة؟</span>
            <span style="font-size:13px;color:#5B4A73">سجّليها والصلوات مش هتتحسب عليكي</span>
          </div>`}
      </div>
      ${active ? `<div style="display:flex;gap:8px"><button class="btn green" data-period="end" style="flex:1">${icon('i-check', 18, '#fff')}خلصت، رجعت أصلّي</button><button class="btn ghost" data-cal="${active.id}" aria-label="عدّلي في التقويم" style="flex:none;color:var(--lilac)">${icon('i-calendar', 20)}</button></div>`
        : `<div style="display:flex;gap:8px"><button class="btn lilac" data-period="start" style="flex:1">بدأت النهارده</button><button class="btn ghost" data-cal style="flex:1;color:var(--lilac)">${icon('i-calendar', 18)}اختاري من التقويم</button></div>`}
    </div>
    <div class="card rise" style="--i:${i++};padding:4px 0">
      <div style="display:flex;align-items:center;gap:12px;padding:12px 14px">
        <div style="flex:1;display:flex;flex-direction:column"><span style="font-size:15px;font-weight:700">${pName ? `${esc(pName)} ${g('يعرف', 'تعرف', pF)}` : 'صاحبتك تعرف'} إنك معذورة</span><span style="font-size:12px" class="muted">عشان ماتبعتلكيش تذكير في الأيام دي · من غير أي تفاصيل</span></div>
        <button class="switch" role="switch" data-share aria-checked="${me.share_period !== false}" aria-label="مشاركة فترة العذر"><span></span></button>
      </div>
    </div>
    ${past.length || avgCycle ? `
    <div class="rise" style="--i:${i++};display:grid;grid-template-columns:repeat(${nextStart ? 3 : 2},minmax(0,1fr));gap:8px">
      <div class="stat"><span class="lbl">متوسط المدة</span><span class="val" style="color:var(--lilac)">${avgLen ? days(avgLen) : '–'}</span></div>
      <div class="stat"><span class="lbl">طول الدورة</span><span class="val" style="color:var(--lilac)">${avgCycle ? days(avgCycle) : '–'}</span></div>
      ${nextStart ? `<div class="stat"><span class="lbl">المتوقع الجاية</span><span class="val" style="color:var(--lilac);font-size:16px;line-height:1.6">${fmtDay(nextStart)}</span></div>` : ''}
    </div>` : ''}
    ${past.length ? `<div class="card rise" style="--i:${i++};padding:6px 14px">
      <h2 class="h2" style="padding:8px 0 4px">آخر مرات</h2>
      ${past.slice(0, 5).map((p, j) => `<button data-cal="${p.id}" style="width:100%;display:flex;justify-content:space-between;align-items:center;padding:10px 0;font-size:14px;background:none;border:none;border-top:${j ? '1px solid #EDF1EF' : 'none'};cursor:pointer;color:var(--ink);font-family:inherit">
        <span style="font-weight:700">${fmtDay(p.start_date)} – ${fmtDay(p.end_date)}</span><span class="muted" style="display:flex;align-items:center;gap:6px">${days(dayDiff(p.start_date, p.end_date) + 1)}${icon('i-pen', 14)}</span></button>`).join('')}
    </div>` : ''}`;
}

/* ---------- screen ---------- */
export function habits(el) {
  const q = new URLSearchParams(location.search).get('tab');
  if (q) tab = q;
  if (tab === 'period' && !store.female) tab = 'quit';

  const TABS = [['quit', 'الإقلاع'], ['sadaqa', 'الصدقة'], ...(store.female ? [['period', 'الدورة']] : [])];
  let first = true;

  const render = () => {
    const body = tab === 'quit' ? quitTab() : tab === 'sadaqa' ? sadaqaTab() : periodTab();
    patch(el, `
    <div class="screen enter">
      <div class="scroll" style="padding:calc(20px + var(--safe-t)) 16px calc(96px + var(--safe-b));display:flex;flex-direction:column;gap:14px">
        <div class="hdr-in">
          <h1 style="margin:0;font-size:26px;font-weight:800;display:flex;align-items:center;gap:8px;line-height:1.4">${icon('i-target', 24, 'var(--primary-dark)')}عاداتي</h1>
          <span style="font-size:13px" class="muted">خطوة خطوة، يوم ورا يوم</span>
        </div>
        ${tabs(TABS, tab, 'margin:0')}
        <div data-key="tab-${tab}" style="display:flex;flex-direction:column;gap:12px">${body}</div>
      </div>
      ${nav('/habits')}
    </div>`);
    if (first) { countUp(el); first = false; }
  };

  el.onclick = async e => {
    const t = e.target.closest('[data-tab]');
    if (t && t.dataset.tab !== tab) {
      play('tap'); tab = t.dataset.tab; history.replaceState(null, '', url(`/habits?tab=${tab}`));
      render(); countUp(el.querySelector(`[data-key="tab-${tab}"]`));
      return;
    }
    const add = e.target.closest('[data-add]');
    if (add) return add.dataset.add === 'habit' ? habitSheet() : sadaqaSheet();

    const eh = e.target.closest('[data-edit-habit]');
    if (eh) return habitSheet(store.habits.find(x => x.id === eh.dataset.editHabit));
    const es = e.target.closest('[data-edit-sadaqa]');
    if (es) return sadaqaSheet(store.sadaqat.find(x => x.id === es.dataset.editSadaqa));
    const rel = e.target.closest('[data-relapse]');
    if (rel) {
      const h = store.habits.find(x => x.id === rel.dataset.relapse);
      const d = store.habitDays(h);
      return confirmSheet({
        title: 'متزعلش، المهم ترجع أقوى',
        text: `العداد هيبدأ من الأول. ${Math.max(d, h.best_days || 0) ? `أحسن رقم ليك (${days(Math.max(d, h.best_days || 0))}) هيفضل محفوظ.` : ''}`,
        ok: 'ابدأ من جديد', cls: 'green',
        run: () => { play('soft'); return relapseHabit(h.id); },
      });
    }
    const dh = e.target.closest('[data-del-habit]');
    if (dh) return confirmSheet({ title: 'تمسح العداد؟', text: 'هيتمسح العداد ده خالص.', ok: 'امسح', cls: 'danger', run: () => deleteHabit(dh.dataset.delHabit) });

    const sd = e.target.closest('[data-sadaqa]');
    if (sd) {
      navigator.vibrate?.(12);
      const on = await toggleSadaqa(sd.dataset.sadaqa).catch(() => null);
      play(on ? 'coin' : 'undo');
      if (on) toast('تقبّل الله منك');
      return;
    }
    const ds = e.target.closest('[data-del-sadaqa]');
    if (ds) return confirmSheet({ title: 'تمسح الصدقة دي؟', text: 'هيتمسح سجلها كمان.', ok: 'امسح', cls: 'danger', run: () => deleteSadaqa(ds.dataset.delSadaqa) });

    const cal = e.target.closest('[data-cal]');
    if (cal) { openPeriodCalendar(store.periods.find(p => p.id === cal.dataset.cal)); return; }
    const pr = e.target.closest('[data-period]');
    if (pr) {
      pr.disabled = true;
      try {
        if (pr.dataset.period === 'start') { await startPeriod(dateKey()); play('chime'); toast('اتسجّلت، ربنا يتقبّل منك'); }
        else { await endPeriod(); play('success'); toast('حمدًا لله على السلامة'); }
      } catch { toast('حصلت مشكلة، جرّبي تاني'); }
      return;
    }
    if (e.target.closest('[data-share-sadaqa]')) {
      await setProfile({ share_sadaqa: !store.me.share_sadaqa }).catch(() => toast('حصلت مشكلة'));
      return;
    }
    if (e.target.closest('[data-share]')) {
      await setProfile({ share_period: store.me.share_period === false }).catch(() => toast('حصلت مشكلة'));
    }
  };

  render();
  const off = store.onChange(render);
  return () => { off(); el.onclick = null; };
}

/* ---------- sheets ---------- */
function confirmSheet({ title, text, ok, cls, run }) {
  sheet(`
    <h2 style="margin:0;font-size:20px;font-weight:800">${title}</h2>
    <span class="muted" style="font-size:14px">${text}</span>
    <div style="display:flex;gap:8px"><button class="btn ${cls}" data-ok style="flex:1">${ok}</button><button class="btn ghost" data-close style="flex:1">إلغاء</button></div>`,
  (el, close) => el.querySelector('[data-ok]').onclick = async () => { close(); try { await run(); } catch { toast('حصلت مشكلة، جرّب تاني'); } });
}

function habitSheet(h = null) {
  const p = store.partner, pName = p?.name, pF = store.partnerFemale;
  const SUGGEST = ['السجاير', 'السوشيال ميديا', 'السهر', 'الشتيمة', 'الأغاني'];
  let shared = h ? !!h.shared : true;
  sheet(`
    <h2 style="margin:0;font-size:20px;font-weight:800">${h ? 'عدّل العداد' : `${g('عايز', 'عايزة', store.female)} ${g('تبطّل', 'تبطّلي', store.female)} إيه؟`}</h2>
    <label class="field"><span>العادة</span><input class="input" name="name" maxlength="40" placeholder="اكتبها هنا" style="padding:0 14px" autocomplete="off" value="${esc(h?.name || '')}"></label>
    ${h ? '' : `<div class="chips">${SUGGEST.map(x => `<button class="chip" data-suggest="${x}">${x}</button>`).join('')}</div>`}
    <label class="field"><span>بقالك كام يوم ${g('مبطّلها', 'مبطّلاها', store.female)}؟</span><input class="input" name="days" type="number" inputmode="numeric" min="0" max="3650" value="${h ? store.habitDays(h) : 0}" style="padding:0 14px;direction:ltr;text-align:right"></label>
    ${p ? `<div style="display:flex;align-items:center;gap:12px;background:#fff;border-radius:14px;padding:12px 14px">
      <div style="flex:1;display:flex;flex-direction:column"><span style="font-size:15px;font-weight:700">${esc(pName)} ${g('يشوف', 'تشوف', pF)} العداد</span><span style="font-size:12px" class="muted">لو ${g('هو', 'هي', pF)} كمان ${g('مبطّلها', 'مبطّلاها', pF)} هيظهر عداد «سوا»</span></div>
      <button class="switch" role="switch" data-sw aria-checked="${shared}" aria-label="مشاركة العداد"><span></span></button></div>` : ''}
    <span class="err" data-err></span>
    <button class="btn-primary" data-save>${h ? 'احفظ التعديل' : 'ابدأ العداد'}</button>
    ${h ? `<button class="btn danger" data-delete>${icon('i-trash', 18)}امسح العداد</button>` : ''}`,
  (el, close) => {
    const name = el.querySelector('[name=name]');
    el.addEventListener('click', async e => {
      const sg = e.target.closest('[data-suggest]');
      if (sg) { name.value = sg.dataset.suggest; el.querySelectorAll('[data-suggest]').forEach(b => b.classList.toggle('on', b === sg)); }
      const sw = e.target.closest('[data-sw]');
      if (sw) { shared = !shared; sw.setAttribute('aria-checked', shared); }
      if (e.target.closest('[data-delete]')) {
        close();
        confirmSheet({ title: 'تمسح العداد؟', text: 'هيتمسح العداد ده خالص.', ok: 'امسح', cls: 'danger', run: () => deleteHabit(h.id) });
        return;
      }
      if (e.target.closest('[data-save]')) {
        const n = name.value.trim();
        if (!n) { el.querySelector('[data-err]').textContent = 'اكتب العادة الأول'; name.focus(); return; }
        const daysAgo = Math.max(0, Math.min(3650, parseInt(el.querySelector('[name=days]').value, 10) || 0));
        close();
        try {
          if (h) { await updateHabit(h.id, { name: n, daysAgo, shared: !!p && shared }); play('chime'); toast('اتعدّل'); }
          else { await addHabit({ name: n, daysAgo, shared: !!p && shared }); play('chime'); toast('العداد بدأ، ربنا يثبّتك'); }
        } catch { toast('حصلت مشكلة، جرّب تاني'); }
      }
    });
  });
}

function sadaqaSheet(s0 = null) {
  let freq = s0?.frequency || 'weekly', remind = s0 ? s0.remind !== false : true;
  const chips = () => FREQ.map(([k, l]) => `<button class="chip ${k === freq ? 'on' : ''}" data-freq="${k}" aria-pressed="${k === freq}" style="flex:1">${l}</button>`).join('');
  sheet(`
    <h2 style="margin:0;font-size:20px;font-weight:800">${s0 ? 'عدّل الصدقة' : 'صدقة ثابتة'}</h2>
    <label class="field"><span>اسمها</span><input class="input" name="title" maxlength="40" placeholder="مثلاً: صدقة الجمعة" style="padding:0 14px" autocomplete="off" value="${esc(s0?.title || '')}"></label>
    <label class="field"><span>المبلغ (اختياري)</span><input class="input" name="amount" type="number" inputmode="decimal" min="0" placeholder="بالجنيه" value="${s0?.amount ?? ''}" style="padding:0 14px;direction:ltr;text-align:right"></label>
    <div class="field"><span>كل قد إيه؟</span><div class="chips" data-freqs>${chips()}</div></div>
    <div style="display:flex;align-items:center;gap:12px;background:#fff;border-radius:14px;padding:12px 14px">
      <div style="flex:1;display:flex;flex-direction:column"><span style="font-size:15px;font-weight:700">فكّرني لو نسيت</span><span style="font-size:12px" class="muted">تنبيه لو الفترة قربت تخلص ولسه</span></div>
      <button class="switch" role="switch" data-sw aria-checked="${remind}" aria-label="فكّرني"><span></span></button></div>
    <span class="err" data-err></span>
    <button class="btn-primary" data-save>${s0 ? 'احفظ التعديل' : 'احفظ'}</button>
    ${s0 ? `<button class="btn danger" data-delete>${icon('i-trash', 18)}امسح الصدقة</button>` : ''}`,
  (el, close) => {
    el.addEventListener('click', async e => {
      const f = e.target.closest('[data-freq]');
      if (f) { freq = f.dataset.freq; el.querySelectorAll('[data-freq]').forEach(b => { b.classList.toggle('on', b === f); b.setAttribute('aria-pressed', b === f); }); }
      const sw = e.target.closest('[data-sw]');
      if (sw) { remind = !remind; sw.setAttribute('aria-checked', remind); }
      if (e.target.closest('[data-delete]')) {
        close();
        confirmSheet({ title: 'تمسح الصدقة دي؟', text: 'هيتمسح سجلها كمان.', ok: 'امسح', cls: 'danger', run: () => deleteSadaqa(s0.id) });
        return;
      }
      if (e.target.closest('[data-save]')) {
        const title = el.querySelector('[name=title]').value.trim();
        if (!title) { el.querySelector('[data-err]').textContent = 'اكتب اسم الصدقة'; return; }
        const amount = parseFloat(el.querySelector('[name=amount]').value) || null;
        close();
        try {
          if (s0) { await updateSadaqa(s0.id, { title, amount, frequency: freq, remind }); toast('اتعدّلت'); }
          else { await addSadaqa({ title, amount, frequency: freq, remind }); toast('اتضافت، ربنا يتقبّل'); }
        } catch { toast('حصلت مشكلة، جرّب تاني'); }
      }
    });
  });
}
