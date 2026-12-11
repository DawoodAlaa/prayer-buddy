import { esc, skyline, moon, patch } from '../util.js';
import { setProfile, pushStatus } from '../store.js';
import { askNotifications } from './notifyPrompt.js';
import { icon } from '../util.js';

/** First run: name (shown to the partner: "داود بيفكّرك بصلاة العصر") and أخ/أخت (wording + period tracking). */
export function welcome(el, done) {
  let name = '', gender = '', error = '';
  const render = () => {
    patch(el, `
    <div class="screen enter">
      <header class="hdr-in" style="position:relative;height:calc(260px + var(--safe-t));background:var(--deep);overflow:hidden;flex:none;border-radius:0 0 28px 28px">
        ${skyline('var(--skyline)')}${moon()}
        <div class="rise" style="--i:1;position:absolute;left:0;right:0;top:calc(64px + var(--safe-t));text-align:center;color:#fff">
          <h1 style="margin:0;font-size:30px;font-weight:800;line-height:1.4">رفيق الصلاة</h1>
          <span style="font-size:15px;color:var(--on-deep-muted)">صلّي مع صاحبك وفكّروا بعض</span>
        </div>
      </header>
      <form id="f" class="scroll" style="padding:24px 16px calc(24px + var(--safe-b));display:flex;flex-direction:column;gap:14px">
        ${pushStatus() === 'ios-install' ? `<button type="button" data-install class="rise" style="--i:2;display:flex;align-items:center;gap:10px;background:var(--cream);border:1px solid var(--cream-line);border-radius:16px;padding:12px 14px;font-family:inherit;text-align:right;cursor:pointer;color:var(--ink)">
          <span style="width:34px;height:34px;border-radius:17px;background:#fff;color:var(--orange-icon);display:flex;align-items:center;justify-content:center;flex:none">${icon('i-bell', 18)}</span>
          <span style="flex:1;display:flex;flex-direction:column"><b style="font-size:14px;color:var(--orange-text)">على الآيفون: ضيف التطبيق للشاشة الرئيسية الأول</b><span style="font-size:12px;color:#5A3B1E">وسجّل من الأيقونة، عشان الإشعارات تشتغل وحسابك مايتغيرش</span></span>
          <span style="font-size:13px;font-weight:800;color:var(--orange-text)">إزاي؟</span>
        </button>` : ''}
        <div class="card rise" style="--i:2;padding:14px;display:flex;flex-direction:column;gap:10px">
          <label for="name" style="font-size:15px;font-weight:800">اسمك إيه؟</label>
          <input id="name" class="input" style="padding:0 14px" maxlength="24" autocomplete="given-name" placeholder="الاسم اللي صاحبك هيشوفه" value="${esc(name)}">
        </div>
        <div class="card rise" style="--i:3;padding:14px;display:flex;flex-direction:column;gap:10px">
          <span style="font-size:15px;font-weight:800">انت…</span>
          <div style="display:flex;gap:8px" role="radiogroup">
            ${[['m', 'أخ'], ['f', 'أخت']].map(([k, l]) => `<button type="button" class="chip ${gender === k ? 'on' : ''}" data-gender="${k}" role="radio" aria-checked="${gender === k}" style="flex:1;height:46px;font-size:16px">${l}</button>`).join('')}
          </div>
          <span style="font-size:12px" class="muted">عشان الكلام يبقى مظبوط${gender === 'f' ? '، وهيظهرلك متابعة فترة العذر' : ''}</span>
        </div>
        ${error ? `<span class="err" role="alert">${esc(error)}</span>` : ''}
        <div style="flex:1"></div>
        <button class="btn-primary rise" style="--i:4;flex:none" type="submit">يلا نبدأ</button>
      </form>
    </div>`);
  };
  el.oninput = e => { if (e.target.id === 'name') name = e.target.value; };
  el.onclick = e => {
    if (e.target.closest('[data-install]')) { askNotifications({ force: true }); return; }
    const gb = e.target.closest('[data-gender]');
    if (gb) { gender = gb.dataset.gender; error = ''; render(); }
  };
  el.onsubmit = async e => {
    e.preventDefault();
    if (!name.trim()) { error = 'اكتب اسمك الأول'; render(); el.querySelector('#name').focus(); return; }
    if (!gender) { error = 'اختار أخ ولا أخت'; render(); return; }
    try { await setProfile({ name: name.trim(), gender }); done(); } catch { error = 'حصلت مشكلة، جرّب تاني'; render(); }
  };
  render();
  setTimeout(() => el.querySelector('#name')?.focus(), 400);
  return () => { el.oninput = el.onsubmit = el.onclick = null; };
}
