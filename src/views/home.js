import { openAdhanSettings, adhanSettings } from '../adhan.js';
import { play } from '../sound.js';
import { ar, icon, esc, initial, dateKey, fmtTime, fmtLeft, toast, skyline, moon, patch, g, days } from '../util.js';
import { FARD, SUNAN, today } from '../prayers.js';
import { store, toggle, remindNow, pushStatus } from '../store.js';
import { askNotifications } from './notifyPrompt.js';
import { nav, tabs } from './nav.js';
import { SETS, loadCounts } from '../adhkar.js';
import { currentSet } from './adhkar.js';
import { askOath } from './oath.js';

const ADHKAR = [
  'أستغفر الله (٣ مرات) · اللهم أنت السلام ومنك السلام',
  'سبحان الله ٣٣ · الحمد لله ٣٣ · الله أكبر ٣٣',
  'لا إله إلا الله وحده لا شريك له، له الملك وله الحمد',
];

let tab = 'fard';

/** Contextual card: this time of day's adhkar + today's wird, and whether the partner did theirs. */
function adhkarCard(now, dk, pName) {
  const k = currentSet(now), set = SETS[k], c = loadCounts(dk)[k] || [];
  const doneN = set.items.filter((it, i) => (c[i] || 0) >= it.n).length;
  const mine = store.dhikrDone(store.me.id, dk, k);
  const his = store.dhikrDone(store.partner?.id, dk, k);
  const wird = store.wirdToday(dk), goal = store.wird.goal_pages;
  const night = k === 'evening';
  return `<div class="rise" style="--i:3;display:flex;gap:8px;flex:none">
    <a data-go="/adhkar?tab=${k}" style="flex:1.5;min-width:0;display:flex;align-items:center;gap:10px;background:#fff;border-radius:16px;padding:10px 12px;box-shadow:0 1px 3px rgba(10,59,46,.06);text-decoration:none;color:var(--ink);cursor:pointer">
      <span style="width:36px;height:36px;border-radius:18px;background:${mine ? 'var(--primary)' : night ? 'var(--lilac-bg)' : 'var(--cream)'};color:${mine ? '#fff' : night ? 'var(--lilac)' : 'var(--gold)'};display:flex;align-items:center;justify-content:center;flex:none">${icon(mine ? 'i-check' : night ? 'i-crescent' : 'i-sun', 19)}</span>
      <span style="display:flex;flex-direction:column;min-width:0"><span style="font-size:14px;font-weight:800">${set.title}</span>
      <span style="font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis" class="muted">${mine ? 'خلصتها' : `${ar(doneN)} من ${ar(set.items.length)}`}${store.partner ? ` · ${esc(pName)} ${his ? '✓' : 'لسه'}` : ''}</span></span>
    </a>
    <a data-go="/adhkar?tab=wird" style="flex:1;min-width:0;display:flex;align-items:center;gap:8px;background:#fff;border-radius:16px;padding:10px 12px;box-shadow:0 1px 3px rgba(10,59,46,.06);text-decoration:none;color:var(--ink);cursor:pointer">
      <span style="width:36px;height:36px;border-radius:18px;background:${wird >= goal ? 'var(--primary)' : 'var(--mint)'};color:${wird >= goal ? '#fff' : 'var(--primary)'};display:flex;align-items:center;justify-content:center;flex:none">${icon(wird >= goal ? 'i-check' : 'i-book', 19)}</span>
      <span style="display:flex;flex-direction:column"><span style="font-size:14px;font-weight:800">الورد</span><span style="font-size:12px" class="muted">${ar(wird)}/${ar(goal)} ص</span></span>
    </a>
  </div>`;
}

export function home(el) {
  const render = () => {
    const now = new Date(), dk = dateKey(now);
    const { at, passed, next } = today(now);
    const me = store.me, p = store.partner;
    const pF = store.partnerFemale;
    const pName = p?.name || g('صاحبك', 'صاحبتك', store.female);
    const done = k => store.isDone(me.id, dk, k);
    const pDone = k => store.isDone(p?.id, dk, k);
    const meExc = store.isExcused(me.id, dk);
    const pExc = store.isExcused(p?.id, dk);
    const period = store.periodOn(me.id, dk);
    const periodDay = period ? Math.round((Date.parse(dk) - Date.parse(period.start_date)) / 86400e3) + 1 : 0;

    let dateLine = '';
    try {
      const day = new Intl.DateTimeFormat('ar-EG', { weekday: 'long' }).format(now);
      const hijri = new Intl.DateTimeFormat('ar-EG-u-ca-islamic-umalqura', { day: 'numeric', month: 'long' }).format(now);
      dateLine = day + '، ' + hijri;
    } catch { /* old browsers */ }

    const streak = store.streak(me.id);
    const list = tab === 'fard' ? FARD.map(([k, n]) => [k, n, fmtTime(at[k])]) : SUNAN;

    patch(el, `
    <div class="screen enter">
      <header class="hdr-in" style="position:relative;background:var(--deep);padding:calc(20px + var(--safe-t)) 20px 52px;border-radius:0 0 28px 28px;overflow:hidden;flex:none">
        ${skyline('var(--skyline)')}${moon()}
        <div style="position:relative;display:flex;flex-direction:column;gap:14px">
          <div style="display:flex;justify-content:space-between;align-items:flex-start">
            <div>
              <span style="font-size:13px;color:var(--on-deep-muted)">${esc(dateLine)}</span>
              <h1 style="margin:0;font-size:26px;font-weight:800;color:#fff;display:flex;align-items:center;gap:8px">نهارك سعيد ${icon('i-sun', 24, 'var(--gold)')}</h1>
            </div>
            <span style="display:flex;align-items:center;gap:6px;background:var(--pill);color:#fff;border-radius:999px;padding:6px 12px;font-size:13px;font-weight:700">${icon('i-flame', 16, '#F08A2C')}${streak ? days(streak) : ar(0) + ' يوم'}</span>
          </div>
          <div class="rise" data-adhan-settings role="button" tabindex="0" aria-label="تنبيه دخول الوقت" style="--i:1;cursor:pointer;background:var(--deep-2);border:1px solid var(--deep-line);border-radius:20px;padding:14px 18px;display:flex;align-items:flex-end;justify-content:space-between">
            <div style="display:flex;flex-direction:column">
              <span style="font-size:13px;color:var(--on-deep-muted);display:flex;align-items:center;gap:6px">الصلاة القادمة ${Object.values(adhanSettings().on).some(Boolean) ? icon('i-bell', 13, 'var(--gold)') : icon('i-mute', 13)}</span>
              <span style="font-size:30px;font-weight:800;color:#fff;line-height:1.4">${next.name}</span>
              <span style="font-size:15px;color:var(--on-deep)">${fmtTime(next.at)}</span>
            </div>
            <span style="display:flex;align-items:center;gap:6px;background:#fff;color:var(--deep);border-radius:999px;padding:6px 12px;font-size:13px;font-weight:700">${icon('i-clock', 16)}${fmtLeft(next.at - now)}</span>
          </div>
        </div>
      </header>

      <div class="rise" style="--i:2;position:relative;margin:-32px 16px 0;background:#fff;border-radius:20px;box-shadow:var(--shadow-float);padding:14px 16px;display:flex;align-items:center;flex:none">
        <div style="flex:1;display:flex;align-items:center;gap:10px">
          <span style="width:40px;height:40px;border-radius:20px;background:${meExc ? 'var(--lilac-bg)' : 'var(--mint)'};display:flex;align-items:center;justify-content:center;color:${meExc ? 'var(--lilac)' : 'var(--primary)'}">${icon(meExc ? 'i-crescent' : 'i-shield', 22)}</span>
          <div style="display:flex;flex-direction:column"><span style="font-size:12px" class="muted">صلواتك النهارده</span>${meExc
            ? `<span style="font-size:18px;font-weight:800;color:var(--lilac);line-height:1.45">${g('معذور', 'معذورة', store.female)}</span>`
            : `<span style="font-size:20px;font-weight:800;color:var(--primary);line-height:1.3">${ar(store.countFard(me.id, dk))} من ${ar(store.requiredFard(me.id, dk).length)}</span>`}</div>
        </div>
        <span style="width:1px;height:40px;background:var(--line);margin:0 10px"></span>
        <div style="flex:1;display:flex;align-items:center;gap:10px">
          <span style="width:40px;height:40px;border-radius:20px;background:var(--cream);color:var(--orange-text);display:flex;align-items:center;justify-content:center;font-size:17px;font-weight:800">${esc(initial(pName))}</span>
          <div style="display:flex;flex-direction:column"><span style="font-size:12px" class="muted">${esc(pName)} · <a data-go="${p ? '/remind' : '/pair'}" style="color:var(--orange-text);font-weight:700;text-decoration:none;cursor:pointer">${p ? g('فكّره', 'فكّرها', pF) : g('اربطه', 'اربطها', pF)}</a></span>${pExc
            ? `<span style="font-size:18px;font-weight:800;color:var(--lilac);line-height:1.45">${g('معذور', 'معذورة', pF)}</span>`
            : `<span style="font-size:20px;font-weight:800;color:var(--orange-text);line-height:1.3">${p ? ar(store.countFard(p.id, dk)) : '–'} من ${ar(p ? store.requiredFard(p.id, dk).length : 5)}</span>`}</div>
        </div>
      </div>

      ${tabs([['fard', 'الفروض'], ['sunan', 'السنن']], tab, '')}

      <div class="scroll" style="padding:12px 16px calc(96px + var(--safe-b));display:flex;flex-direction:column;gap:8px">
        ${period ? `
        <div class="rise" data-key="period" style="--i:3;display:flex;align-items:center;gap:12px;background:var(--lilac-bg);border:1px solid var(--lilac-line);border-radius:16px;padding:10px 14px;flex:none">
          <span style="width:36px;height:36px;border-radius:18px;background:#fff;display:flex;align-items:center;justify-content:center;color:var(--lilac);flex:none">${icon('i-crescent', 20)}</span>
          <div style="flex:1;display:flex;flex-direction:column"><span style="font-size:14px;font-weight:800;color:var(--lilac)">فترة العذر · اليوم ${ar(periodDay)}</span><span style="font-size:12px;color:#5B4A73">الصلوات مش متحسوبة عليكي والسلسلة مش هتتقطع</span></div>
          <a data-go="/habits?tab=period" style="font-size:13px;font-weight:800;color:var(--lilac);text-decoration:none;cursor:pointer;padding:8px 4px">خلصت؟</a>
        </div>` : ''}
        ${['default', 'denied', 'ios-install', 'in-app'].includes(pushStatus()) ? `<button class="rise" data-notify style="--i:3;flex:none;display:flex;align-items:center;gap:10px;background:var(--cream);border:1px solid var(--cream-line);border-radius:16px;padding:10px 14px;font-family:inherit;text-align:right;cursor:pointer;color:var(--ink)">
          <span style="width:34px;height:34px;border-radius:17px;background:#fff;color:var(--orange-icon);display:flex;align-items:center;justify-content:center;flex:none">${icon('i-bell', 18)}</span>
          <span style="flex:1;display:flex;flex-direction:column"><b style="font-size:14px;color:var(--orange-text)">الإشعارات مش شغالة</b><span style="font-size:12px;color:#5A3B1E">${pushStatus() === 'ios-install' ? 'ضيف التطبيق للشاشة الرئيسية عشان توصلك' : pushStatus() === 'in-app' ? 'افتح التطبيق من Chrome مش من واتساب' : 'فعّلها عشان يوصلك تذكير صاحبك'}</span></span>
          <span style="font-size:13px;font-weight:800;color:var(--orange-text)">فعّل</span>
        </button>` : ''}
        ${adhkarCard(now, dk, pName)}
        <div style="display:flex;align-items:center;gap:10px;padding:0 14px;font-size:12px;flex:none" class="muted">
          <span style="flex:1">الصلاة</span><span style="width:44px;text-align:center">${g('أنا', 'أنا', 0)}</span><span style="width:36px;text-align:center;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(pName)}</span><span style="width:44px"></span>
        </div>
        <div data-key="list-${tab}" style="display:flex;flex-direction:column;gap:8px">
          ${list.map(([k, name, sub], i) => {
            const mine = done(k), his = pDone(k);
            const kMe = store.isExcused(me.id, dk, k), kHe = store.isExcused(p?.id, dk, k);
            const canRemind = p && !his && !kHe && passed[k];
            const meCol = kMe && !mine
              ? `<span class="exc-pill" role="img" aria-label="${g('معذور', 'معذورة', store.female)}">${g('معذور', 'معذورة', store.female)}</span>`
              : `<button class="me-btn ${mine ? 'done' : ''}" data-toggle="${k}" aria-pressed="${mine}" aria-label="${mine ? 'إلغاء: صليت ' : 'صليت '}${name}">${mine ? icon('i-check', 22, '#fff') : ''}</button>`;
            const hisCol = his ? `<span class="him-done" role="img" aria-label="${esc(pName)} ${g('صلّى', 'صلّت', pF)}">${icon('i-check', 15, '#fff')}</span>`
              : kHe ? `<span class="him-exc" role="img" aria-label="${esc(pName)} ${g('معذور', 'معذورة', pF)}"></span>`
              : `<span class="him-not" role="img" aria-label="${esc(pName)} لسه"></span>`;
            return `<div class="row rise" style="--i:${i + 4}">
              <div style="flex:1;min-width:0;display:flex;flex-direction:column">
                <span style="font-size:17px;font-weight:700;line-height:1.4">${name}</span>
                <span style="font-size:13px" class="muted">${sub}</span>
              </div>
              ${meCol}
              <div style="width:36px;height:44px;display:flex;align-items:center;justify-content:center">${hisCol}</div>
              <div style="width:44px;display:flex;justify-content:center">
                ${canRemind ? `<button class="bell-btn" data-remind="${k}" aria-label="${g('فكّر', 'فكّري', store.female)} ${esc(pName)} بـ${name}">${icon('i-bell', 21, 'var(--orange-icon)')}</button>`
                            : `<span style="width:44px;height:44px;display:flex;align-items:center;justify-content:center">${icon('i-bell', 20, '#B4C0BB')}</span>`}
              </div>
            </div>`;
          }).join('')}
        </div>
      </div>
      ${nav('/')}
    </div>`);
  };

  el.onclick = async e => {
    if (e.target.closest('[data-adhan-settings]')) { openAdhanSettings(); return; }
    if (e.target.closest('[data-notify]')) { askNotifications({ force: true }).then(render); return; }
    const t = e.target.closest('[data-tab]');
    if (t) { if (t.dataset.tab !== tab) play('tap'); tab = t.dataset.tab; render(); return; }
    const gBtn = e.target.closest('[data-toggle]');
    if (gBtn) {
      const key = gBtn.dataset.toggle;
      // Marking (not un-marking) needs the oath typed by hand.
      if (!store.isDone(store.me.id, dateKey(), key)) {
        const name = [...FARD, ...SUNAN].find(([x]) => x === key)[1];
        if (!(await askOath(name))) return;
      }
      navigator.vibrate?.(12);
      try {
        const nowDone = await toggle(key);
        play(nowDone ? 'done' : 'undo');
        if (nowDone && store.partnerRule?.adhkar && FARD.some(([k]) => k === key)) {
          toast(ADHKAR[Math.floor(Math.random() * ADHKAR.length)], 4500);
        }
      } catch { toast('ماقدرناش نحفظ، اتأكد من النت'); }
      return;
    }
    const r = e.target.closest('[data-remind]');
    if (r) {
      const k = r.dataset.remind;
      const name = [...FARD, ...SUNAN].find(([x]) => x === k)[1];
      r.classList.remove('sent'); void r.offsetWidth; r.classList.add('sent');
      play('send');
      r.disabled = true;
      const res = await remindNow(k);
      r.disabled = false;
      const pn = store.partner.name;
      toast(!res.ok ? 'ماوصلش التذكير، جرّب تاني'
        : res.excused ? `${pn} ${g('معذور', 'معذورة', store.partnerFemale)} النهارده، مش هيتبعت تذكير`
        : res.sent === 0 ? `التذكير اتسجّل، بس ${pn} لسه ${g('مفعّلش', 'مفعّلتش', store.partnerFemale)} الإشعارات فمش هيوصل. ${g('قوله', 'قوليها', store.partnerFemale)} ${g('يفعّلها', 'تفعّلها', store.partnerFemale)}`
        : `اتبعت ل${pn} تذكير بـ${name}`, res.sent === 0 ? 5000 : 2600);
    }
  };

  render();
  const off = store.onChange(render);
  const tick = setInterval(render, 30000);   // keep "next prayer" countdown + bell states fresh
  return () => { off(); clearInterval(tick); el.onclick = null; };
}
