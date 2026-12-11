/* On opening the app: "صليت؟" for today's fard prayers whose time came in and that aren't marked yet. */
import { ar, icon, esc, fmtTime, dateKey, sheet, toast, g } from '../util.js';
import { FARD, today } from '../prayers.js';
import { store, toggle } from '../store.js';
import { askOath } from './oath.js';
import { play } from '../sound.js';

/** Today's due, unmarked, non-excused fard prayers. */
export function missingToday(now = new Date()) {
  if (!store.me?.name) return [];
  const dk = dateKey(now), { at } = today(now);
  return FARD.filter(([k]) => at[k] <= now && !store.isDone(store.me.id, dk, k) && !store.isExcused(store.me.id, dk, k));
}

let open = false;

export function askPrayed(tries = 0) {
  // wait for any other sheet (e.g. the notifications one) to close first
  if (document.querySelector('.sheet') && tries < 120) { setTimeout(() => askPrayed(tries + 1), 1000); return; }
  const list = missingToday();
  if (!list.length || open) return;
  open = true;
  const F = store.female, { at } = today(), dk = dateKey();
  let left = list.length, prayed = 0;

  const row = ([k, n], i) => `
    <div class="ask-row" data-row="${k}" style="--i:${i}">
      <div style="flex:1;display:flex;flex-direction:column;line-height:1.4">
        <span style="font-size:17px;font-weight:800">${n}</span>
        <span style="font-size:12px" class="muted">${fmtTime(at[k])}</span>
      </div>
      <button class="btn green" data-yes="${k}" style="height:42px;padding:0 14px;font-size:14px">${icon('i-check', 16, '#fff')}صليت</button>
      <button class="btn ghost" data-no="${k}" style="height:42px;padding:0 14px;font-size:14px">لسه</button>
    </div>`;

  const { el, close } = sheet(`
    <div style="display:flex;align-items:center;gap:12px">
      <span style="width:48px;height:48px;border-radius:24px;background:var(--mint);color:var(--primary);display:flex;align-items:center;justify-content:center;flex:none">${icon('i-shield', 24)}</span>
      <div style="flex:1;display:flex;flex-direction:column">
        <h2 style="margin:0;font-size:21px;font-weight:800">${g('صليت', 'صليتي', F)} النهارده؟</h2>
        <span style="font-size:13px" class="muted">${list.length === 1 ? 'في صلاة وقتها دخل ولسه ماعلّمتش عليها' : `في ${ar(list.length)} صلوات وقتها دخل ولسه ماعلّمتش عليهم`}</span>
      </div>
    </div>
    <div data-list style="display:flex;flex-direction:column;gap:8px">${list.map(row).join('')}</div>
    <button class="btn ghost" data-close style="background:transparent;border:none;color:var(--muted);height:40px;font-size:14px">بعدين</button>`,
  (sh, close) => {
    const finish = () => {
      if (--left > 0) return;
      setTimeout(() => {
        close();
        if (prayed && prayed === list.length) { play('success'); toast('ما شاء الله، تقبّل الله منك'); }
        else if (prayed < list.length) toast(`${g('صلّيها', 'صلّيها', F)} دلوقتي قبل ما وقتها يخلص، ربنا يعينك`, 3500);
      }, 500);
    };
    const resolveRow = (k, ok) => {
      const r = sh.querySelector(`[data-row="${k}"]`);
      r.classList.add(ok ? 'yes' : 'no');
      r.querySelectorAll('button').forEach(b => b.remove());
      r.insertAdjacentHTML('beforeend', ok
        ? `<span class="ask-done">${icon('i-check', 20, '#fff')}</span>`
        : `<span style="font-size:13px;font-weight:700" class="muted">${g('صلّيها', 'صلّيها', F)} لما تقدر</span>`);
      finish();
    };
    sh.addEventListener('click', async e => {
      const y = e.target.closest('[data-yes]');
      if (y) {
        const k = y.dataset.yes, name = FARD.find(([x]) => x === k)[1];
        if (!(await askOath(name))) return;                 // the oath, as everywhere else
        if (!store.isDone(store.me.id, dk, k)) await toggle(k, dk).catch(() => {});
        play('done'); prayed++;
        resolveRow(k, true);
        return;
      }
      const n = e.target.closest('[data-no]');
      if (n) { play('soft'); resolveRow(n.dataset.no, false); }
    });
  });
  // closing by "بعدين" or the backdrop
  const obs = new MutationObserver(() => { if (!el.isConnected) { open = false; obs.disconnect(); } });
  obs.observe(document.body, { childList: true });
  return close;
}

/** Ask on start, and again when coming back after a while. */
export function startAskPrayed() {
  setTimeout(askPrayed, 900);   // after the screen has settled
  let hiddenAt = 0;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) hiddenAt = Date.now();
    else if (hiddenAt && Date.now() - hiddenAt > 20 * 60e3) setTimeout(askPrayed, 600);
  });
}
