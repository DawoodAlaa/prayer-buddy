import { url } from '../base.js';
import { openAdhanSettings, adhanSettings } from '../adhan.js';
import { play, soundOn, setSound } from '../sound.js';
import { icon, esc, initial, toast, skyline, moon, patch, g, sheet } from '../util.js';
import { store, linkPartner, pushStatus, partnerHasPush, setProfile } from '../store.js';
import { askNotifications } from './notifyPrompt.js';
import { nav } from './nav.js';

const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

const adhanSummary = () => {
  const s = adhanSettings(), n = Object.values(s.on).filter(Boolean).length;
  return n === 0 ? 'مقفول' : `${n === 5 ? 'كل الصلوات' : `${n} صلوات`} · ${s.sound ? 'بصوت جرس' : 'من غير صوت'}`;
};

export function pair(el) {
  let copied = false, codeVal = '', error = '', busy = false;
  let pushState = pushStatus() === 'granted' ? 'on' : 'off';
  let partnerPush = null;   // does my partner have notifications on?
  partnerHasPush().then(v => { partnerPush = v; render(); });

  const render = () => {
    const me = store.me, p = store.partner;
    const shareText = `تعالى نصلّي سوا على «رفيق الصلاة»\nالكود بتاعي: ${me.pair_code}\n${location.origin}${url('/pair')}?code=${encodeURIComponent(me.pair_code)}`;
    const iosBlocked = isIOS && !standalone();

    patch(el, `
    <div class="screen enter">
      <div class="scroll">
        <header class="hdr-in" style="position:relative;height:calc(180px + var(--safe-t));background:var(--deep);overflow:hidden;flex:none">
          ${skyline('var(--skyline)', 'bottom:20px')}${moon('bottom:20px')}
          <div style="position:absolute;left:0;right:0;top:calc(56px + var(--safe-t));display:flex;justify-content:center">
            <span class="rise" style="--i:1;width:72px;height:72px;border-radius:36px;background:var(--primary);border:4px solid var(--deep);color:#fff;display:flex;align-items:center;justify-content:center;font-size:28px;font-weight:800">${esc(initial(me.name))}</span>
            <span class="rise" style="--i:2;width:72px;height:72px;border-radius:36px;background:var(--gold);border:4px solid var(--deep);color:#5A2E06;display:flex;align-items:center;justify-content:center;font-size:28px;font-weight:800;margin-right:-18px">${p ? esc(initial(p.name)) : '؟'}</span>
          </div>
        </header>
        <div style="position:relative;margin-top:-28px;background:var(--bg);border-radius:28px 28px 0 0;padding:20px 16px calc(96px + var(--safe-b));display:flex;flex-direction:column;gap:14px">
          <div class="rise" style="--i:3;display:flex;flex-direction:column;align-items:center;text-align:center">
            <h1 style="margin:0;font-size:24px;font-weight:800;display:flex;align-items:center;gap:8px;line-height:1.4">${g('صلّي مع صاحبك', 'صلّي مع صاحبتك', store.female)} ${icon('i-users-fill', 24, 'var(--primary)')}</h1>
            <span style="font-size:14px" class="muted">${p ? `انت و${esc(p.name)} مربوطين · كل واحد يشوف التاني صلّى إيه` : 'كل واحد يشوف التاني صلّى إيه ويفكّره لو نسي'}</span>
          </div>
          <div class="card rise" style="--i:4;padding:14px;display:flex;flex-direction:column;gap:8px">
            <span style="font-size:15px;font-weight:800">الكود بتاعك</span>
            <div style="display:flex;gap:8px;align-items:center">
              <span style="flex:1;height:54px;border-radius:14px;background:var(--bg);display:flex;align-items:center;justify-content:center;font-size:26px;font-weight:800;letter-spacing:3px;direction:ltr;color:var(--deep)">${esc(me.pair_code)}</span>
              <button id="copyBtn" aria-label="${copied ? 'اتنسخ' : 'انسخ الكود'}" style="width:54px;height:54px;border:none;border-radius:14px;background:var(--primary-dark);color:#fff;display:flex;align-items:center;justify-content:center;cursor:pointer;flex:none">${icon(copied ? 'i-check' : 'i-copy', 22, '#fff')}</button>
            </div>
            <span style="font-size:12px" class="muted">ابعته لصاحبك عشان تربطوا حساباتكم · <a href="https://wa.me/?text=${encodeURIComponent(shareText)}" target="_blank" rel="noopener" style="font-weight:700;text-decoration:none">ابعته واتساب</a></span>
          </div>
          <div class="card rise" style="--i:5;padding:14px;display:flex;flex-direction:column;gap:10px">
            <label for="code" style="font-size:15px;font-weight:800">صاحبك بعتلك كود؟</label>
            <div style="position:relative">
              <input id="code" class="input" placeholder="اكتب الكود هنا" autocomplete="off" autocapitalize="characters" spellcheck="false" value="${esc(codeVal)}">
              <svg width="20" height="20" style="position:absolute;left:14px;top:14px;color:var(--muted)" aria-hidden="true"><use href="#i-link"/></svg>
            </div>
            ${error ? `<span class="err" role="alert">${esc(error)}</span>` : ''}
            <button id="linkBtn" ${busy ? 'disabled' : ''} style="height:50px;border:none;border-radius:14px;background:var(--primary-dark);color:#fff;font-size:16px;font-weight:800;cursor:pointer;box-shadow:0 4px 12px rgba(12,80,56,.25)">${busy ? 'بنربط…' : 'اربط الحساب'}</button>
          </div>
          <div class="rise" style="--i:6;background:var(--cream);border:1px solid var(--cream-line);border-radius:18px;padding:14px;display:flex;flex-direction:column;gap:10px">
            <div style="display:flex;gap:10px;align-items:flex-start">
              <span style="width:36px;height:36px;border-radius:18px;background:#fff;display:flex;align-items:center;justify-content:center;color:var(--orange-icon);flex:none">${icon('i-bell', 20)}</span>
              <div style="flex:1;display:flex;flex-direction:column"><span style="font-size:15px;font-weight:800;color:var(--orange-text)">تنبيهات صاحبك</span><span style="font-size:13px;color:#5A3B1E">عشان يوصلك تذكيره ومواعيد الصلاة</span></div>
              <button id="allowBtn" ${pushState === 'on' ? 'disabled' : ''} style="height:40px;padding:0 14px;border:none;border-radius:12px;background:var(--orange-text);color:#fff;font-size:14px;font-weight:700;cursor:pointer;flex:none">${pushState === 'on' ? 'شغالة' : iosBlocked ? 'إزاي؟' : 'فعّلها'}</button>
            </div>
            <span style="font-size:12px;color:#5A3B1E${iosBlocked ? ';font-weight:700' : ''}">على الآيفون: ضيف التطبيق للشاشة الرئيسية الأول (مشاركة ← إضافة للشاشة الرئيسية)</span>
            ${p && partnerPush !== null ? `<span style="display:flex;align-items:center;gap:6px;font-size:13px;font-weight:700;color:${partnerPush ? 'var(--primary)' : '#B3261E'}">${icon(partnerPush ? 'i-check' : 'i-x', 14)}${esc(p.name)} ${partnerPush ? g('مفعّل الإشعارات', 'مفعّلة الإشعارات', store.partnerFemale) : `${g('مفعّلش', 'مفعّلتش', store.partnerFemale)} الإشعارات، فالتذكير مش هيوصل${g('له', 'لها', store.partnerFemale)}`}</span>` : ''}
          </div>
          <button class="card rise" data-profile style="--i:7;display:flex;align-items:center;gap:12px;padding:12px 14px;border:none;width:100%;text-align:right;font-family:inherit;color:var(--ink);cursor:pointer">
            <span style="width:36px;height:36px;border-radius:18px;background:var(--primary);color:#fff;display:flex;align-items:center;justify-content:center;flex:none;font-weight:800">${esc(initial(me.name))}</span>
            <div style="flex:1;display:flex;flex-direction:column"><span style="font-size:15px;font-weight:700">حسابي</span><span style="font-size:12px" class="muted">${esc(me.name)} · ${g('أخ', 'أخت', store.female)}</span></div>
            <span style="color:var(--muted)">${icon('i-pen', 18)}</span>
          </button>
          <button class="card rise" data-adhan-settings style="--i:7;display:flex;align-items:center;gap:12px;padding:12px 14px;border:none;width:100%;text-align:right;font-family:inherit;color:var(--ink);cursor:pointer">
            <span style="width:36px;height:36px;border-radius:18px;background:var(--cream);color:var(--orange-icon);display:flex;align-items:center;justify-content:center;flex:none">${icon('i-bell', 20)}</span>
            <div style="flex:1;display:flex;flex-direction:column"><span style="font-size:15px;font-weight:700">تنبيه دخول الوقت</span><span style="font-size:12px" class="muted">${adhanSummary()}</span></div>
            <span style="transform:scaleX(1);color:var(--muted)">${icon('i-chev', 18)}</span>
          </button>
          <div class="card rise" style="--i:8;display:flex;align-items:center;gap:12px;padding:12px 14px">
            <span style="width:36px;height:36px;border-radius:18px;background:var(--mint);color:var(--primary);display:flex;align-items:center;justify-content:center;flex:none">${icon(soundOn() ? 'i-sound' : 'i-mute', 20)}</span>
            <div style="flex:1;display:flex;flex-direction:column"><span style="font-size:15px;font-weight:700">الأصوات</span><span style="font-size:12px" class="muted">صوت خفيف لما تعلّم صلاة أو تعدّ ذكر</span></div>
            <button class="switch" role="switch" data-sound aria-checked="${soundOn()}" aria-label="الأصوات"><span></span></button>
          </div>
        </div>
      </div>
      ${nav('/pair')}
    </div>`);
  };

  el.oninput = e => { if (e.target.id === 'code') { codeVal = e.target.value; if (error) { error = ''; } } };
  el.onclick = async e => {
    if (e.target.closest('[data-sound]')) { setSound(!soundOn()); render(); return; }
    if (e.target.closest('[data-adhan-settings]')) { openAdhanSettings(); return; }
    if (e.target.closest('[data-profile]')) { profileSheet(); return; }
    if (e.target.closest('#copyBtn')) {
      try { await navigator.clipboard.writeText(store.me.pair_code); } catch { /* insecure context */ }
      copied = true; render();
      setTimeout(() => { copied = false; render(); }, 2000);
    }
    if (e.target.closest('#linkBtn') && !busy) {
      if (!codeVal.trim()) { error = 'اكتب الكود الأول'; render(); return; }
      busy = true; error = ''; render();
      const res = await linkPartner(codeVal);
      busy = false;
      if (res.ok) { codeVal = ''; toast(`اتربطت مع ${res.name || store.partner?.name || 'صاحبك'}`); } else error = res.error;
      render();
    }
    if (e.target.closest('#allowBtn')) {
      await askNotifications({ force: true });
      pushState = pushStatus() === 'granted' ? 'on' : 'off';
      render();
    }
  };

  // /pair?code=XXX from a WhatsApp invite → prefill
  const q = new URLSearchParams(location.search).get('code');
  if (q && !store.partner) codeVal = q;

  render();
  const off = store.onChange(() => { if (document.activeElement?.id !== 'code') render(); });
  return () => { off(); el.onclick = el.oninput = null; };
}

/** Edit my name and أخ/أخت. */
function profileSheet() {
  let gender = store.me.gender || 'm';
  sheet(`
    <h2 style="margin:0;font-size:20px;font-weight:800">حسابي</h2>
    <label class="field"><span>اسمك</span><input class="input" name="name" maxlength="24" value="${esc(store.me.name)}" style="padding:0 14px" autocomplete="off"></label>
    <div class="field"><span>انت…</span><div style="display:flex;gap:8px">${[['m', 'أخ'], ['f', 'أخت']].map(([k, l]) => `<button class="chip ${gender === k ? 'on' : ''}" data-gender="${k}" style="flex:1;height:44px;font-size:15px">${l}</button>`).join('')}</div></div>
    <span class="err" data-err></span>
    <button class="btn-primary" data-save>احفظ</button>`,
  (el, close) => el.addEventListener('click', async e => {
    const gb = e.target.closest('[data-gender]');
    if (gb) { gender = gb.dataset.gender; el.querySelectorAll('[data-gender]').forEach(b => b.classList.toggle('on', b === gb)); }
    if (e.target.closest('[data-save]')) {
      const name = el.querySelector('[name=name]').value.trim();
      if (!name) { el.querySelector('[data-err]').textContent = 'اكتب اسمك'; return; }
      close();
      try { await setProfile({ name, gender }); toast('اتحفظ'); } catch { toast('حصلت مشكلة، جرّب تاني'); }
    }
  }));
}
