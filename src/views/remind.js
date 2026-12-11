import { play } from '../sound.js';
import { icon, esc, initial, toast, skyline, patch, g } from '../util.js';
import { store, saveRule, remindNow } from '../store.js';
import { today } from '../prayers.js';
import { dateKey } from '../util.js';

const CHIPS = [['all', 'الكل'], ['fajr', 'الفجر'], ['dhuhr', 'الظهر'], ['asr', 'العصر'], ['maghrib', 'المغرب'], ['isha', 'العشاء']];
const METHODS = f => [f ? 'ابعتلها تذكير دلوقتي' : 'ابعتله تذكير دلوقتي', 'قبل الصلاة بـ١٠ دقايق', 'أول ما وقت الصلاة يدخل', f ? 'يتكرر لحد ما تعلّم إنها صلّت' : 'يتكرر لحد ما يعلّم إنه صلّى'];

export function remind(el, go) {
  if (!store.partner) { go('/pair', true); return; }
  let chip = store.rule.prayer_key || 'asr', method = store.rule.method ?? 0, sent = false, busy = false;
  let motivate = store.rule.motivate ?? true, adhkar = store.rule.adhkar ?? false;
  const pName = store.partner.name, pF = store.partnerFemale, F = store.female;

  const render = () => {
    patch(el, `
    <div class="screen enter">
      <header class="hdr-in" style="position:relative;background:var(--mint-header);padding:calc(16px + var(--safe-t)) 20px 22px;border-radius:0 0 28px 28px;overflow:hidden;flex:none">
        ${skyline('var(--skyline-light)', 'height:110px')}
        <div style="position:relative;display:flex;flex-direction:column;gap:14px">
          <div style="display:flex;justify-content:flex-end"><button class="icon-btn" data-go="/" aria-label="رجوع">${icon('i-back', 20)}</button></div>
          <div class="rise" style="--i:1;display:flex;align-items:center;gap:12px">
            <span style="width:52px;height:52px;border-radius:26px;background:var(--gold);border:3px solid #fff;color:#5A2E06;display:flex;align-items:center;justify-content:center;font-size:22px;font-weight:800;flex:none">${esc(initial(pName))}</span>
            <div><h1 style="margin:0;font-size:24px;font-weight:800;line-height:1.4">${g('فكّر', 'فكّري', F)} ${esc(pName)}</h1><span style="font-size:13px;color:var(--muted-2)">${g('اختار', 'اختاري', F)} إمتى وإزاي ${g('يوصله', 'يوصلها', pF)} التذكير</span></div>
          </div>
        </div>
      </header>
      <div class="scroll" style="padding:16px 16px calc(24px + var(--safe-b));display:flex;flex-direction:column;gap:16px">
        ${store.periodOn(store.partner.id, dateKey()) ? `<div class="rise" style="--i:2;display:flex;align-items:center;gap:10px;background:var(--lilac-bg);border:1px solid var(--lilac-line);border-radius:14px;padding:10px 14px;color:var(--lilac);font-size:13px;font-weight:700">${icon('i-crescent', 18)}${esc(pName)} ${g('معذور', 'معذورة', pF)} النهارده، التذكيرات هترجع لوحدها بعد كده</div>` : ''}
        <div class="chips rise" style="--i:2">${CHIPS.map(([k, c]) => `<button class="chip ${k === chip ? 'on' : ''}" data-chip="${k}" aria-pressed="${k === chip}">${c}</button>`).join('')}</div>
        <div class="rise" style="--i:3;display:flex;flex-direction:column;gap:8px"><h2 class="h2">طريقة التذكير</h2>
          <div style="display:flex;flex-direction:column;gap:8px">${METHODS(pF).map((m, i) => `<button class="method ${i === method ? 'on' : ''}" data-method="${i}" aria-pressed="${i === method}"><span class="dot"></span><span style="flex:1">${m}</span><span class="bell">${icon('i-bell', 20, 'var(--orange-icon)')}</span></button>`).join('')}</div>
        </div>
        <div class="rise" style="--i:4;display:flex;flex-direction:column;gap:8px">
          <h2 class="h2">إعدادات إضافية</h2>
          <div style="background:#fff;border-radius:16px;box-shadow:0 1px 3px rgba(10,59,46,.06)">
            <div style="display:flex;align-items:center;gap:12px;padding:12px 14px;border-bottom:1px solid #EDF1EF">
              <div style="flex:1;display:flex;flex-direction:column"><span style="font-size:15px;font-weight:700">رسالة تحفيزية يومية</span><span style="font-size:12px" class="muted">رسالة قصيرة ${g('تشجعه', 'تشجعها', pF)} على الالتزام</span></div>
              <button class="switch" role="switch" data-sw="motivate" aria-checked="${motivate}" aria-label="رسالة تحفيزية يومية"><span></span></button>
            </div>
            <div style="display:flex;align-items:center;gap:12px;padding:12px 14px">
              <div style="flex:1;display:flex;flex-direction:column"><span style="font-size:15px;font-weight:700">أذكار بعد الصلاة</span><span style="font-size:12px" class="muted">${g('تظهر له بعد ما يعلّم إنه صلّى', 'تظهر لها بعد ما تعلّم إنها صلّت', pF)}</span></div>
              <button class="switch" role="switch" data-sw="adhkar" aria-checked="${adhkar}" aria-label="أذكار بعد الصلاة"><span></span></button>
            </div>
          </div>
        </div>
        <div style="flex:1"></div>
        <button class="btn-primary rise" id="sendBtn" ${busy ? 'disabled' : ''} style="--i:5;flex:none">${icon('i-bell', 20)}<span>${method === 0 ? (sent ? 'اتبعت ل' + esc(pName) : 'ابعت التذكير') : (sent ? 'اتحفظ' : 'احفظ الإعدادات')}</span></button>
      </div>
    </div>`);
  };

  el.onclick = async e => {
    const c = e.target.closest('[data-chip]'); if (c) { play('tap'); chip = c.dataset.chip; sent = false; render(); return; }
    const m = e.target.closest('[data-method]'); if (m) { method = +m.dataset.method; sent = false; render(); return; }
    const s = e.target.closest('[data-sw]');
    if (s) {
      if (s.dataset.sw === 'motivate') motivate = !motivate; else adhkar = !adhkar;
      sent = false; render(); return;
    }
    if (e.target.closest('#sendBtn') && !busy) {
      busy = true; render();
      const saved = await saveRule({ prayer_key: chip, method, motivate, adhkar });
      let ok = saved.ok;
      if (method === 0) {
        // "الكل" now → remind about the prayer whose time is current.
        const key = chip === 'all' ? currentPrayer() : chip;
        ok = (await remindNow(key)).ok && ok;
      }
      busy = false; sent = ok; render();
      play(ok ? (method === 0 ? 'send' : 'chime') : 'error');
      if (!ok) toast('حصلت مشكلة، جرّب تاني');
    }
  };

  render();
  return () => { el.onclick = null; };
}

function currentPrayer() {
  const { at } = today();
  const now = new Date();
  const order = ['isha', 'maghrib', 'asr', 'dhuhr', 'fajr'];
  return order.find(k => at[k] <= now) || 'isha';
}
