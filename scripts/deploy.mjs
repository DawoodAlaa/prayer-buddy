// Ship a new version to GitHub Pages and push it to every open app.
//   npm run deploy              → build + publish to the gh-pages branch + announce the new version
//   npm run deploy -- --backend → also push DB migrations and redeploy the Edge Functions (needs Supabase linked)
//
// How the update reaches people "in the same moment":
//   - with Supabase set up (.env): after GitHub Pages serves the new version, a Realtime broadcast tells every open app;
//   - always: apps check /version.json whenever they come back to the foreground (and every 5 minutes).
import { execSync } from 'node:child_process';
import fs from 'node:fs';
// CLI auth: the access token saved in .env.secrets (never committed)
if (!process.env.SUPABASE_ACCESS_TOKEN && fs.existsSync('.env.secrets')) {
  const t = fs.readFileSync('.env.secrets', 'utf8').match(/^SUPABASE_ACCESS_TOKEN=(.+)$/m);
  if (t) process.env.SUPABASE_ACCESS_TOKEN = t[1].trim();
}
import os from 'node:os';
import path from 'node:path';

const version = new Date().toISOString().replace(/[-:.TZ]/g, '').slice(0, 14);
const run = (cmd, opts = {}) => execSync(cmd, { stdio: opts.capture ? 'pipe' : 'inherit', encoding: 'utf8', ...opts, env: { ...process.env, ...opts.env } })?.toString().trim();
const step = t => console.log(`\n▶ ${t}`);
const readEnv = f => fs.existsSync(f)
  ? Object.fromEntries(fs.readFileSync(f, 'utf8').split(/\r?\n/).filter(l => /^\w+=/.test(l)).map(l => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]))
  : {};
const env = readEnv('.env');

// owner/repo from the git remote → Pages URL https://<owner>.github.io/<repo>/
const remote = run('git remote get-url origin', { capture: true });
const [, owner, repo] = remote.match(/github\.com[:/]([^/]+)\/([^/.]+)/) || [];
if (!owner) { console.error('مفيش remote لـ GitHub'); process.exit(1); }
const base = `/${repo}/`;
const site = `https://${owner.toLowerCase()}.github.io${base}`;

if (process.argv.includes('--backend')) {
  step('الداتابيز والـ Functions');
  try {
    run('npx --yes supabase@latest db push --linked', { env: { SUPABASE_YES: '1' } });
    run('node scripts/setup-backend.mjs --functions', { env: { SUPABASE_YES: '1' } });
  } catch {
    // e.g. the CLI token expired — still ship the app, and say what's missing
    console.log('✘ تحديث Supabase ماتمّش (غالباً التوكن خلص). الموقع هيتنشر عادي، والداتابيز/الـ functions محتاجين توكن جديد.');
  }
}

step(`بناء النسخة ${version}`);
run('npx vite build', { env: { APP_VERSION: version, BASE_PATH: base, MSYS_NO_PATHCONV: '1' } });

step('نشر على GitHub Pages (فرع gh-pages)');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-pages-'));
fs.cpSync('dist', tmp, { recursive: true });
const g = cmd => run(cmd, { cwd: tmp });
g('git init -q -b gh-pages');
g('git config core.autocrlf false');
g(`git -c user.name="${run('git config user.name', { capture: true })}" -c user.email="${run('git config user.email', { capture: true })}" add -A`);
g(`git -c user.name="${run('git config user.name', { capture: true })}" -c user.email="${run('git config user.email', { capture: true })}" commit -q -m "نشر النسخة ${version}"`);
for (let i = 1; ; i++) {                 // the network can blip: retry a few times
  try { g(`git push -q -f ${remote} gh-pages`); break; }
  catch (e) { if (i >= 4) throw e; console.log(`الرفع ماتمّش، محاولة ${i + 1}…`); execSync(process.platform === 'win32' ? 'timeout /t 5 >nul' : 'sleep 5', { shell: true }); }
}
fs.rmSync(tmp, { recursive: true, force: true });

step('مستني GitHub Pages ينشر النسخة الجديدة…');
let live = false;
for (let i = 0; i < 60 && !live; i++) {
  await new Promise(r => setTimeout(r, 5000));
  try {
    const v = await fetch(`${site}version.json?t=${Date.now()}`, { cache: 'no-store' }).then(r => (r.ok ? r.json() : null));
    live = v?.version === version;
  } catch { /* not yet */ }
  process.stdout.write(live ? ' ✔\n' : '.');
}
if (!live) console.log('\nلسه مانشرش، بس هيوصل للناس أول ما ينشر (التطبيق بيشيك لوحده).');

if (env.VITE_SUPABASE_URL && env.VITE_SUPABASE_ANON_KEY) {
  step('إعلان النسخة الجديدة لكل الأجهزة المفتوحة (Supabase Realtime)');
  const r = await fetch(`${env.VITE_SUPABASE_URL}/realtime/v1/api/broadcast`, {
    method: 'POST',
    headers: { apikey: env.VITE_SUPABASE_ANON_KEY, Authorization: `Bearer ${env.VITE_SUPABASE_ANON_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ messages: [{ topic: 'app-updates', event: 'release', payload: { version }, private: false }] }),
  });
  console.log(r.ok ? '✔ اتبعت' : `✘ ${r.status} ${await r.text()}`);
}

console.log(`\n✔ النسخة ${version} على ${site}`);
