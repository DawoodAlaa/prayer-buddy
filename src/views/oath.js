import { play } from '../sound.js';
/* القَسَم: before marking a prayer, type the oath by hand (no paste). Resolves true if confirmed. */
import { icon, esc, sheet, g } from '../util.js';
import { store } from '../store.js';

const norm = s => s
  .replace(/[ً-ْٰـ]/g, '')   // tashkeel + tatweel
  .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
  .replace(/[^؀-ۿ\s]/g, '').replace(/\s+/g, ' ').trim();

export function oathText(prayerName) {
  const p = prayerName.startsWith('سنة') || ['الضحى', 'الوتر'].includes(prayerName) ? prayerName : `صلاة ${prayerName}`;
  return `أقسم بالله العظيم إني ${g('صليت', 'صليت', store.female)} ${p}`;
}

export function askOath(prayerName) {
  const text = oathText(prayerName), target = norm(text);
  return new Promise(resolve => {
    let ok = false, settled = false;
    const finish = v => { if (!settled) { settled = true; resolve(v); } };
    const { el } = sheet(`
      <div style="display:flex;align-items:center;gap:12px">
        <span style="width:48px;height:48px;border-radius:24px;background:var(--mint);color:var(--primary);display:flex;align-items:center;justify-content:center;flex:none">${icon('i-pen', 24)}</span>
        <div style="display:flex;flex-direction:column">
          <h2 style="margin:0;font-size:20px;font-weight:800">${g('احلف واكتب بإيدك', 'احلفي واكتبي بإيدك', store.female)}</h2>
          <span style="font-size:13px" class="muted">ربنا مطّلع، والصدق مع نفسك أولى</span>
        </div>
      </div>
      <div style="background:#fff;border:1px dashed var(--line-2);border-radius:14px;padding:14px;text-align:center;font-family:'Amiri','Cairo',serif;font-size:22px;line-height:1.8;color:var(--primary-dark)" aria-label="النص المطلوب">${esc(text)}</div>
      <label class="field"><span>${g('اكتبها هنا', 'اكتبيها هنا', store.female)} (من غير نسخ ولصق)</span>
        <textarea data-oath rows="2" autocomplete="off" autocorrect="off" spellcheck="false" style="width:100%;border-radius:14px;border:2px solid var(--line-2);padding:10px 14px;font-family:'Amiri','Cairo',serif;font-size:20px;line-height:1.7;resize:none;outline:none;background:#fff;color:var(--ink);transition:border-color .25s"></textarea>
      </label>
      <div style="height:6px;background:var(--line);border-radius:3px;overflow:hidden"><div data-bar style="width:0;height:6px;background:var(--primary);border-radius:3px;transition:width .25s var(--ease-out)"></div></div>
      <span data-msg style="font-size:13px;min-height:20px;font-weight:700" class="muted"></span>
      <div style="display:flex;gap:8px">
        <button class="btn green" data-ok disabled style="flex:1.4">${icon('i-check', 18, '#fff')}${g('سجّل', 'سجّلي', store.female)} إني صليت</button>
        <button class="btn ghost" data-close style="flex:1">إلغاء</button>
      </div>`,
    (sh, close) => {
      const ta = sh.querySelector('[data-oath]'), btn = sh.querySelector('[data-ok]');
      const bar = sh.querySelector('[data-bar]'), msg = sh.querySelector('[data-msg]');
      const block = e => { e.preventDefault(); msg.textContent = 'لازم تكتبها بإيدك'; msg.style.color = '#B3261E'; ta.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-6px)' }, { transform: 'translateX(6px)' }, { transform: 'translateX(0)' }], { duration: 250 }); };
      ['paste', 'drop'].forEach(ev => ta.addEventListener(ev, block));
      ta.addEventListener('beforeinput', e => { if (e.inputType === 'insertFromPaste' || e.inputType === 'insertFromDrop' || e.inputType === 'insertReplacementText' && (e.data || '').length > 3) block(e); });
      ta.addEventListener('input', () => {
        const v = norm(ta.value);
        // how much of the oath is typed correctly so far
        let i = 0; while (i < v.length && v[i] === target[i]) i++;
        const wrong = i < v.length;
        bar.style.width = `${Math.round((i / target.length) * 100)}%`;
        bar.style.background = wrong ? '#C0564B' : 'var(--primary)';
        ta.style.borderColor = wrong ? '#E3A39C' : v === target ? 'var(--primary)' : 'var(--line-2)';
        if (wrong) play('error');
        if (v === target && !ok) play('ready');
        ok = v === target;
        btn.disabled = !ok;
        msg.style.color = '';
        msg.textContent = ok ? 'تمام، تقبّل الله' : wrong ? 'في حرف مش مظبوط' : '';
        if (ok) btn.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.04)' }, { transform: 'scale(1)' }], { duration: 300 });
      });
      btn.onclick = () => { if (!ok) return; finish(true); close(); };
      sh.querySelector('[data-close]').addEventListener('click', () => finish(false));
    });
    // closing by the backdrop counts as cancel
    const obs = new MutationObserver(() => { if (!el.isConnected) { finish(false); obs.disconnect(); } });
    obs.observe(document.body, { childList: true });
  });
}
