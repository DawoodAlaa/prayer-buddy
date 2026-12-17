import { play } from '../sound.js';
import { ar, icon, esc, initial, dateKey, addDays, patch, countUp, days, skyline, sheet, toast, g } from '../util.js';
import { FARD_KEYS, today } from '../prayers.js';
import { store, setProfile, toggle } from '../store.js';
import { askOath } from './oath.js';
import { score, history, POINTS } from '../score.js';
import { nav } from './nav.js';

const NAME_OF = { fajr: 'الفجر', dhuhr: 'الظهر', asr: 'العصر', maghrib: 'المغرب', isha: 'العشاء' };
const DAYS = ['السبت', 'الأحد', 'الاتنين', 'التلات', 'الأربع', 'الخميس', 'الجمعة'];

function weekRange(now) {
  const idx = (now.getDay() + 1) % 7;          // Saturday = 0
  const start = addDays(now, -idx);
  start.setHours(12, 0, 0, 0);
  return { start, idx, days: DAYS.map((_, i) => addDays(start, i)) };
}

function rangeLabel(a, b) {
  const month = d => new Intl.DateTimeFormat('ar-EG', { month: 'long' }).format(d);
  return a.getMonth() === b.getMonth()
    ? `${ar(a.getDate())} – ${ar(b.getDate())} ${month(b)}`
    : `${ar(a.getDate())} ${month(a)} – ${ar(b.getDate())} ${month(b)}`;
}

/* ---------- the weekly prayer grid (from the original design) ---------- */
function grid(week, idx, now, pName) {
  const me = store.me.id, p = store.partner?.id;
  const { at } = today(now);
  const HALF = { done: ['var(--primary)', 'var(--orange-2)'], exc: ['var(--excused)', 'var(--excused)'], none: ['var(--line)', 'var(--line)'] };
  let anyExc = false;
  const rows = week.map((d, i) => {
    const dk = dateKey(d);
    const cells = FARD_KEYS.map((k, j) => {
      const m = store.isDone(me, dk, k), h = store.isDone(p, dk, k);
      const meExc = store.isExcused(me, dk, k), hisExc = store.isExcused(p, dk, k);
      const isDue = i < idx || (i === idx && at[k] <= now);
      const ms = m ? 'done' : meExc ? 'exc' : 'none', hs = h ? 'done' : hisExc ? 'exc' : 'none';
      if (ms === 'exc' || hs === 'exc') anyExc = true;
      let cls = 'none', style = '';
      if (m && h) cls = 'both';
      else if (ms === 'exc' && hs === 'exc') cls = 'exc';
      else if (ms !== 'none' || hs !== 'none') { cls = 'half'; style = `background:linear-gradient(to right,${HALF[hs][1]} 50%,${HALF[ms][0]} 50%)`; }
      if (!isDue && cls === 'none') style = 'opacity:.45';
      const editable = isDue && !(meExc && !m);   // my own past/current prayers can be fixed
      return `<span class="cell ${cls}" style="--d:${i * 5 + j};${style}${editable ? ';cursor:pointer' : ''}" ${editable ? `data-cell="${dk}|${k}" role="button" tabindex="0" aria-label="عدّل ${NAME_OF[k]} يوم ${DAYS[i]}"` : ''}>${m && h ? icon('i-check', 13, '#fff') : ''}</span>`;
    }).join('');
    return `<div class="grid-row" style="${i === idx ? 'background:#EEF5F1' : ''}"><span style="font-size:14px;font-weight:700;text-align:right">${DAYS[i]}</span>${cells}</div>`;
  }).join('');
  const L = (cls, label) => `<span style="display:flex;align-items:center;gap:6px"><span class="cell ${cls}" style="width:14px;height:14px;margin:0;animation:none"></span>${label}</span>`;
  return `
    <div style="display:flex;gap:12px;font-size:12px;color:var(--muted-2);align-items:center;justify-content:center;flex-wrap:wrap">
      ${L('both', 'انتوا الاتنين')}${L('me', 'أنت بس')}${L('him', `${esc(pName)} بس`)}${L('none', 'محدش')}${anyExc ? L('exc', 'عذر') : ''}
    </div>
    <div class="card" style="padding:10px;display:flex;flex-direction:column;gap:2px">
      <div class="grid-row" style="height:auto;font-size:12px;font-weight:600;color:var(--muted);text-align:center;padding-bottom:6px"><span style="text-align:right">اليوم</span><span>فجر</span><span>ظهر</span><span>عصر</span><span>مغرب</span><span>عشاء</span></div>
      <div>${rows}</div>
    </div>`;
}

/* ---------- badges ---------- */
function badges(r, nDays) {
  const out = [];
  if (r.fardMax && r.fard === r.fardMax) out.push(['i-shield', 'الفروض كاملة']);
  if (r.dhikr >= nDays * 2) out.push(['i-sun', 'أذكار كل يوم']);
  if (r.pages >= 50) out.push(['i-book', `${ar(r.pages)} صفحة`]);
  if (r.sunnah >= nDays * 3) out.push(['i-heart', 'محافظ على السنن']);
  if (r.sadaqa) out.push(['i-heart', 'اتصدّق']);
  if (r.habits.some(h => h.days >= 7)) out.push(['i-target', 'أسبوع من غير العادة']);
  return out;
}

export function stats(el, go) {
  let first = true;
  const render = () => {
    const now = new Date();
    const { idx, days: week } = weekRange(now);
    const p = store.partner, pName = p?.name || g('صاحبك', 'صاحبتك', store.female), pF = store.partnerFemale;
    const meS = score(store.me.id, week), heS = p ? score(p.id, week) : null;
    const hist = p ? history(4) : [];
    const wins = hist.filter(h => h.me > h.him).length, losses = hist.filter(h => h.him > h.me).length;
    const lead = heS ? meS.total - heS.total : 0;
    const share = heS && meS.total + heS.total ? Math.round((meS.total / (meS.total + heS.total)) * 100) : 50;
    const nDays = idx + 1;

    const msg = !p ? `${g('اربط صاحبك', 'اربطي صاحبتك', store.female)} عشان تتنافسوا`
      : lead > 0 ? `انت ${g('متقدم', 'متقدمة', store.female)} بـ${ar(lead)} نقطة، ${g('كمّل', 'كمّلي', store.female)} كده`
      : lead < 0 ? `${esc(pName)} ${g('سابقك', 'سابقاك', pF)} بـ${ar(-lead)} نقطة، ${g('الحقه', 'الحقها', pF)}`
      : meS.total ? 'متعادلين، مين هيسبق؟' : 'الأسبوع لسه بادئ، يلا';

    const avatar = (name, bg, color, isLead) => `
      <div style="position:relative;display:flex;flex-direction:column;align-items:center;gap:4px;flex:1;min-width:0">
        <span class="${isLead ? 'crown' : ''}" style="height:22px;color:var(--gold);display:flex;align-items:flex-end">${isLead ? icon('i-crown', 24) : ''}</span>
        <span style="width:58px;height:58px;border-radius:29px;background:${bg};color:${color};border:3px solid ${isLead ? 'var(--gold)' : 'var(--deep-line)'};display:flex;align-items:center;justify-content:center;font-size:24px;font-weight:800;transition:border-color .4s">${esc(initial(name))}</span>
        <span style="font-size:13px;color:var(--on-deep-muted);max-width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(name)}</span>
      </div>`;

    // category rows: [icon, label, points hint, mine, his, display(v), countsForPoints]
    const sadaqaHidden = v => v === null;
    const cats = [
      ['i-shield', 'الفروض', `${ar(POINTS.fard)} نقط للصلاة · العذر محسوب`, meS.fard, heS?.fard, v => `${ar(v)}/${ar(meS.fardMax)}`],
      ['i-check', 'السنن', `${ar(POINTS.sunnah)} نقط للسنة`, meS.sunnah, heS?.sunnah, v => ar(v)],
      ['i-sun', 'الأذكار', `${ar(POINTS.dhikr)} نقط لكل ورد أذكار`, meS.dhikr, heS?.dhikr, v => ar(v)],
      ['i-book', 'الورد', `${ar(POINTS.page)} نقطة للصفحة`, meS.pages, heS?.pages, v => `${ar(v)} ص`],
      ['i-heart', 'الصدقة', `${ar(POINTS.sadaqa)} نقط للمرة`, meS.sadaqa, heS?.sadaqa, v => sadaqaHidden(v) ? icon('i-lock', 14) : `${ar(v)} مرة`],
      ['i-target', 'الإقلاع', `${ar(POINTS.cleanDay)} نقطة لكل يوم نضيف`, meS.clean, heS?.clean, v => `${ar(v)} يوم`],
      ['i-flame', 'السلسلة', 'أيام الفروض كاملة ورا بعض', store.streak(store.me.id), p ? store.streak(p.id) : undefined, v => days(v)],
    ];
    const catRow = ([ic, label, hint, mine, his, fmt], i) => {
      const a = mine ?? 0, b = his ?? 0, max = Math.max(a, b, 1);
      const meWin = p && a > b, heWin = p && b > a;
      return `<div class="duel-row rise" style="--i:${i + 3}">
        <div style="display:flex;align-items:center;gap:8px">
          <span style="width:30px;height:30px;border-radius:15px;background:var(--mint);color:var(--primary);display:flex;align-items:center;justify-content:center;flex:none">${icon(ic, 16)}</span>
          <div style="flex:1;display:flex;flex-direction:column;line-height:1.35"><span style="font-size:14px;font-weight:800">${label}</span><span style="font-size:11px" class="muted">${hint}</span></div>
        </div>
        <div style="display:flex;align-items:center;gap:8px">
          <span class="duel-val me ${meWin ? 'win' : ''}">${meWin ? icon('i-crown', 13) : ''}${fmt(mine)}</span>
          <div class="duel">
            <div class="half me"><i style="width:${mine === null ? 0 : (a / max) * 100}%"></i></div>
            <div class="half him"><i style="width:${p && !(his === null) ? (b / max) * 100 : 0}%"></i></div>
          </div>
          <span class="duel-val him ${heWin ? 'win' : ''}">${p ? fmt(his) : '–'}${heWin ? icon('i-crown', 13) : ''}</span>
        </div>
      </div>`;
    };

    const habitList = (list, own) => list.length ? list.map(h => `<span class="pill" style="height:28px;background:${own ? 'var(--mint)' : 'var(--cream)'};color:${own ? 'var(--primary)' : 'var(--orange-text)'}">${esc(h.name)} · ${days(h.days)}${own && !h.shared ? ` ${icon('i-lock', 11)}` : ''}</span>`).join('')
      : `<span style="font-size:12px" class="muted">مفيش</span>`;
    const myHabits = store.myHabits().map(h => ({ name: h.name, days: store.habitDays(h), shared: h.shared }));
    const hisHabits = store.partnerHabits().map(h => ({ name: h.name, days: store.habitDays(h) }));

    const badgeRow = (r, own) => {
      const b = badges(r, nDays);
      return b.length ? b.map(([ic, l], i) => `<span class="badge ${own ? '' : 'him'}" style="--i:${i}">${icon(ic, 14)}${l}</span>`).join('') : `<span style="font-size:12px" class="muted">لسه، الأسبوع طويل</span>`;
    };

    patch(el, `
    <div class="screen enter">
      <div class="scroll" style="padding:calc(20px + var(--safe-t)) 16px calc(96px + var(--safe-b));display:flex;flex-direction:column;gap:14px">
        <div class="hdr-in" style="display:flex;justify-content:space-between;align-items:center">
          <div>
            <h1 style="margin:0;font-size:26px;font-weight:800;display:flex;align-items:center;gap:8px;line-height:1.4">${icon('i-calendar', 24, 'var(--primary-dark)')}الأسبوع ده</h1>
            <span style="font-size:13px" class="muted">${rangeLabel(week[0], week[6])}</span>
          </div>
          <button class="icon-btn" data-go="/" aria-label="رجوع للرئيسية" style="box-shadow:0 1px 3px rgba(10,59,46,.08)">${icon('i-chev', 20)}</button>
        </div>

        <div class="rise" style="--i:1;position:relative;overflow:hidden;background:var(--deep);border-radius:24px;padding:16px 16px 18px;color:#fff;box-shadow:var(--shadow-float)">
          ${skyline('var(--skyline)', 'height:90px;opacity:.7')}
          <div style="position:relative;display:flex;align-items:flex-start;gap:6px">
            ${avatar(store.me.name || 'انت', 'var(--primary)', '#fff', p && lead > 0)}
            <div style="flex:1.3;display:flex;flex-direction:column;align-items:center;gap:2px;padding-top:24px">
              <div style="display:flex;align-items:baseline;gap:10px;direction:rtl">
                <span data-count="${meS.total}" style="font-size:30px;font-weight:800;color:#fff">${ar(meS.total)}</span>
                <span style="font-size:13px;color:var(--on-deep-muted);font-weight:700">ضد</span>
                <span data-count="${heS?.total || 0}" style="font-size:30px;font-weight:800;color:var(--gold)">${p ? ar(heS.total) : '–'}</span>
              </div>
              <span style="font-size:11px;color:var(--on-deep-muted)">نقطة</span>
            </div>
            ${avatar(pName, 'var(--gold)', '#5A2E06', p && lead < 0)}
          </div>
          <div style="position:relative;margin-top:12px;height:12px;border-radius:6px;background:var(--orange-2);overflow:hidden;display:flex">
            <div class="tug" style="width:${share}%;background:var(--primary);border-left:2px solid var(--deep)"></div>
          </div>
          <div style="position:relative;margin-top:12px;display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
            <span style="font-size:14px;font-weight:800">${msg}</span>
            ${p ? `<span style="display:flex;align-items:center;gap:5px;font-size:12px;color:var(--on-deep-muted)">آخر ٤ أسابيع ${hist.slice().reverse().map(h => `<i class="wk" style="background:${h.me > h.him ? 'var(--primary)' : h.him > h.me ? 'var(--orange-2)' : 'var(--deep-line)'}" title="${ar(h.me)}–${ar(h.him)}"></i>`).join('')}</span>` : `<a data-go="/pair" style="color:var(--gold);font-weight:800;text-decoration:none;cursor:pointer">اربط دلوقتي</a>`}
          </div>
          ${p && (wins || losses) ? `<span style="position:relative;display:block;margin-top:4px;font-size:12px;color:var(--on-deep-muted)">كسبت ${ar(wins)} · ${esc(pName)} ${g('كسب', 'كسبت', pF)} ${ar(losses)}</span>` : ''}
        </div>

        <div class="card rise" style="--i:2;padding:12px 14px;display:flex;flex-direction:column;gap:4px">
          <div style="display:flex;align-items:center;justify-content:space-between">
            <h2 class="h2">المنافسة بالتفصيل</h2>
            <button data-how style="background:none;border:none;color:var(--primary-dark);font-family:inherit;font-size:12px;font-weight:700;cursor:pointer;padding:8px 0">إزاي بتتحسب؟</button>
          </div>
          <div style="display:flex;justify-content:space-between;font-size:11px;font-weight:700;padding:0 2px" class="muted"><span>انت</span><span>${esc(pName)}</span></div>
          ${cats.map(catRow).join('')}
          ${!store.me.share_sadaqa ? `<button data-share-sadaqa class="btn ghost" style="height:40px;font-size:13px;margin-top:6px">${icon('i-lock', 14)}صدقتك مش محسوبة، ${g('شارك', 'شاركي', store.female)} عدد المرات بس (من غير مبالغ)</button>` : ''}
        </div>

        <div class="card rise" style="--i:10;padding:14px;display:flex;flex-direction:column;gap:10px">
          <h2 class="h2">العادات اللي بتحاربوها</h2>
          <div style="display:flex;flex-direction:column;gap:6px"><span style="font-size:12px;font-weight:700" class="muted">انت</span><div style="display:flex;gap:6px;flex-wrap:wrap">${habitList(myHabits, true)}</div></div>
          ${p ? `<div style="display:flex;flex-direction:column;gap:6px"><span style="font-size:12px;font-weight:700" class="muted">${esc(pName)}</span><div style="display:flex;gap:6px;flex-wrap:wrap">${habitList(hisHabits, false)}</div></div>` : ''}
        </div>

        <div class="card rise" style="--i:11;padding:14px;display:flex;flex-direction:column;gap:10px">
          <h2 class="h2">شارات الأسبوع</h2>
          <div style="display:flex;gap:6px;flex-wrap:wrap">${badgeRow(meS, true)}</div>
          ${p ? `<span style="font-size:12px;font-weight:700" class="muted">${esc(pName)}</span><div style="display:flex;gap:6px;flex-wrap:wrap">${badgeRow(heS, false)}</div>` : ''}
        </div>

        <div class="rise" style="--i:12;margin-top:4px;display:flex;align-items:baseline;justify-content:space-between;gap:8px"><h2 class="h2">الصلوات يوم بيوم</h2><span style="font-size:12px" class="muted">دوس على أي خانة تعدّل صلاتك</span></div>
        <div class="rise" style="--i:12;display:flex;flex-direction:column;gap:10px">${grid(week, idx, now, pName)}</div>
      </div>
      ${nav('/stats')}
    </div>`);
    if (first) { countUp(el); first = false; if (p && lead > 0) setTimeout(() => play('sparkle'), 700); }
  };

  el.onclick = async e => {
    const cell = e.target.closest('[data-cell]');
    if (cell) return editPrayer(...cell.dataset.cell.split('|'));
    if (e.target.closest('[data-how]')) {
      sheet(`<h2 style="margin:0;font-size:20px;font-weight:800">النقط بتتحسب إزاي؟</h2>
        <div class="card" style="padding:4px 14px">${[
          ['كل صلاة فرض', POINTS.fard], ['كل سنة', POINTS.sunnah], ['أذكار الصباح / المساء / التيجان', POINTS.dhikr],
          ['كل صفحة قرآن', POINTS.page], ['كل مرة صدقة (لو متشاركة)', POINTS.sadaqa], ['كل يوم من غير العادة (المتشاركة)', POINTS.cleanDay],
        ].map(([l, n], i) => `<div style="display:flex;justify-content:space-between;padding:12px 0;${i ? 'border-top:1px solid #EDF1EF' : ''}"><span style="font-weight:700">${l}</span><span style="font-weight:800;color:var(--primary)">${ar(n)}</span></div>`).join('')}</div>
        <span style="font-size:13px" class="muted">صلوات العذر بتتحسب كأنها اتصلّت، عشان محدش يخسر بسبب عذر. والنقط بتبدأ من الصفر كل سبت.</span>
        <button class="btn green" data-close>تمام</button>`);
      return;
    }
    if (e.target.closest('[data-share-sadaqa]')) {
      await setProfile({ share_sadaqa: true }).catch(() => toast('حصلت مشكلة'));
      toast('صدقتك بقت محسوبة، والمبالغ والأسماء فضلت سر');
    }
  };

  render();
  const off = store.onChange(render);
  return () => { off(); el.onclick = null; };
}

/** Fix one of my prayers on a past day (marking needs the oath, like everywhere else). */
function editPrayer(dk, k) {
  const done = store.isDone(store.me.id, dk, k);
  const day = new Intl.DateTimeFormat('ar-EG', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(dk + 'T12:00'));
  sheet(`
    <h2 style="margin:0;font-size:20px;font-weight:800">${NAME_OF[k]} · ${day}</h2>
    <span class="muted" style="font-size:14px">${done ? 'متعلّمة إنك صليتها.' : 'مش متعلّمة.'}</span>
    <div style="display:flex;gap:8px">
      ${done ? '<button class="btn danger" data-unmark style="flex:1">ماصليتهاش</button>' : `<button class="btn green" data-mark style="flex:1">${icon('i-check', 18, '#fff')}صليتها</button>`}
      <button class="btn ghost" data-close style="flex:1">إلغاء</button>
    </div>`,
  (el, close) => el.addEventListener('click', async e => {
    if (e.target.closest('[data-mark]')) {
      close();
      if (!(await askOath(NAME_OF[k]))) return;
      await toggle(k, dk).catch(() => toast('حصلت مشكلة'));
      play('done');
    }
    if (e.target.closest('[data-unmark]')) {
      close();
      await toggle(k, dk).catch(() => toast('حصلت مشكلة'));
      play('undo');
    }
  }));
}
