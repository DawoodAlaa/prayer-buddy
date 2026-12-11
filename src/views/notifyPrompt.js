/* Getting notifications switched on — the only way reminders reach you when the app is closed. */
import { icon, esc, sheet, toast, g } from '../util.js';
import { store, pushStatus, enablePush, transferLink } from '../store.js';
import { play } from '../sound.js';

const SEEN = 'pb_notify_asked';
const isAndroid = /Android/i.test(navigator.userAgent);

const shareIcon = `<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" style="vertical-align:-3px;color:#0A84FF"><g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M8 7l4-4 4 4"/><path d="M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1"/></g></svg>`;

const step = (n, html) => `<div style="display:flex;gap:12px;align-items:flex-start"><span style="width:28px;height:28px;border-radius:14px;background:var(--primary-dark);color:#fff;display:flex;align-items:center;justify-content:center;font-weight:800;flex:none">${n}</span><span style="font-size:15px;line-height:1.7;padding-top:1px">${html}</span></div>`;

/** Show the right sheet for this device. force = ignore "asked recently". Resolves when the sheet closes. */
export function askNotifications({ force = false } = {}) {
  const st = pushStatus();
  if (st === 'granted' || st === 'unsupported') return Promise.resolve(st);
  const last = +localStorage.getItem(SEEN) || 0;
  const gap = st === 'denied' ? 3 * 86400e3 : 12 * 3600e3;
  if (!force && Date.now() - last < gap) return Promise.resolve(st);
  localStorage.setItem(SEEN, String(Date.now()));

  const F = store.female, pName = store.partner?.name;
  const who = pName ? `تذكير ${esc(pName)}` : g('تذكير صاحبك', 'تذكير صاحبتك', F);
  const head = (title, sub) => `
    <div style="display:flex;align-items:center;gap:12px">
      <span style="width:52px;height:52px;border-radius:26px;background:var(--cream);color:var(--orange-icon);display:flex;align-items:center;justify-content:center;flex:none">${icon('i-bell', 28)}</span>
      <div style="flex:1;display:flex;flex-direction:column"><h2 style="margin:0;font-size:21px;font-weight:800;line-height:1.4">${title}</h2><span style="font-size:13px" class="muted">${sub}</span></div>
    </div>`;

  let html;
  if (st === 'in-app') {
    html = `${head('افتح التطبيق من المتصفح', 'إنت فاتحه من جوه واتساب أو تطبيق تاني، والإشعارات مابتشتغلش هنا')}
      <div class="card" style="padding:16px;display:flex;flex-direction:column;gap:14px">
        ${isAndroid
          ? `${step(1, 'دوس على الزرار تحت يفتحه في <b>Chrome</b>')}${step(2, 'فعّل الإشعارات من هناك')}${step(3, 'ومن قايمة ⋮ اختار <b>«إضافة إلى الشاشة الرئيسية»</b> عشان يبقى تطبيق')}`
          : `${step(1, 'دوس على ⋯ أو «فتح في المتصفح» واختار <b>Safari</b>')}${step(2, 'ضيفه للشاشة الرئيسية من زرار المشاركة')}${step(3, 'افتحه من الأيقونة وفعّل الإشعارات')}`}
      </div>
      ${isAndroid ? `<button class="btn green" data-chrome>افتح في Chrome</button>` : ''}
      <span style="font-size:12px;line-height:1.7" class="muted">${isAndroid ? 'حسابك هيتنقل معاك زي ما هو: اسمك وربطك وكل حاجة.' : 'ملحوظة: في المتصفح هتبدأ بحساب جديد، فسجّل اسمك واربط بالكود تاني.'}</span>
      <button class="btn ghost" data-close>تمام</button>`;
  } else if (st === 'ios-install') {
    html = `${head('ضيف التطبيق للشاشة الرئيسية', `على الآيفون الإشعارات مش بتشتغل من سفاري، لازم من أيقونة التطبيق`)}
      <div class="card" style="padding:16px;display:flex;flex-direction:column;gap:14px">
        ${step(1, `دوس على زرار المشاركة ${shareIcon} تحت في سفاري`)}
        ${step(2, 'انزل واختار <b>«إضافة إلى الشاشة الرئيسية»</b> ثم <b>«إضافة»</b>')}
        ${step(3, 'افتح <b>رفيق الصلاة</b> من الأيقونة الجديدة، وهيطلب منك تفعّل الإشعارات')}
      </div>
      <span style="font-size:12px;line-height:1.7" class="muted">ملحوظة: التطبيق من الأيقونة بيبدأ بحساب جديد، فهتسجّل اسمك وتربط مع ${pName ? esc(pName) : g('صاحبك', 'صاحبتك', F)} بالكود تاني. محتاج iOS 16.4 أو أحدث.</span>
      <button class="btn green" data-close>فهمت</button>`;
  } else if (st === 'denied') {
    html = `${head('الإشعارات مقفولة', `عشان كده ${who} مش بيوصلك`)}
      <div class="card" style="padding:16px;display:flex;flex-direction:column;gap:14px">
        ${isAndroid
          ? `${step(1, 'دوس على علامة القفل جنب العنوان فوق في كروم (أو اضغط مطوّل على أيقونة التطبيق ← معلومات التطبيق)')}${step(2, 'اختار <b>الأذونات ← الإشعارات</b> وخليها <b>مسموح</b>')}${step(3, 'ارجع للتطبيق')}`
          : `${step(1, 'افتح <b>الإعدادات</b> في الآيفون')}${step(2, 'اختار <b>الإشعارات ← رفيق الصلاة</b>')}${step(3, 'شغّل <b>السماح بالإشعارات</b>')}`}
      </div>
      <button class="btn green" data-close>تمام</button>`;
  } else {
    html = `${head(g('فعّل الإشعارات', 'فعّلي الإشعارات', F), `عشان يوصلك ${who} وتنبيه دخول وقت الصلاة، حتى والتطبيق مقفول`)}
      <div class="card" style="padding:14px;display:flex;flex-direction:column;gap:10px;font-size:14px">
        <span style="display:flex;gap:8px;align-items:center">${icon('i-check', 16, 'var(--primary)')}${who} لما ${g('يفكّرك', 'تفكّرك', store.partnerFemale)}</span>
        <span style="display:flex;gap:8px;align-items:center">${icon('i-check', 16, 'var(--primary)')}دخول وقت كل صلاة</span>
        <span style="display:flex;gap:8px;align-items:center">${icon('i-check', 16, 'var(--primary)')}«صليت» من الإشعار على طول</span>
      </div>
      <button class="btn green" data-enable>${icon('i-bell', 18, '#fff')}${g('فعّل', 'فعّلي', F)} الإشعارات</button>
      <button class="btn ghost" data-close style="background:transparent;border:none;color:var(--muted);height:40px;font-size:14px">بعدين</button>`;
  }

  return new Promise(resolve => {
    const { el } = sheet(`<div style="display:flex;flex-direction:column;gap:14px">${html}</div>`, (sh, close) => {
      sh.querySelector('[data-chrome]')?.addEventListener('click', async () => {
        const link = await transferLink();
        // Android intent: open this exact URL (with the account) in Chrome
        location.href = `intent://${link.replace(/^https?:\/\//, '')}#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(link)};end`;
      });
      sh.querySelector('[data-enable]')?.addEventListener('click', async e => {
        e.currentTarget.disabled = true;
        const r = await enablePush();
        close();
        if (r.ok) { play('chime'); toast('الإشعارات اتفعّلت، هيوصلك التذكير حتى والتطبيق مقفول'); }
        else if (r.reason === 'denied') setTimeout(() => askNotifications({ force: true }), 500);
        else toast('ماقدرناش نفعّل الإشعارات على الجهاز ده');
      });
    });
    const obs = new MutationObserver(() => { if (!el.isConnected) { obs.disconnect(); resolve(pushStatus()); } });
    obs.observe(document.body, { childList: true });
  });
}
