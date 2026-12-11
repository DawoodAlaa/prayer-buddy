// One-time (and re-runnable) Supabase setup for the linked project.
// Needs: `npx supabase login` + `npx supabase link --project-ref <ref>` done first.
//   node scripts/setup-backend.mjs            → keys, .env, migrations, secrets, Vault, functions
//   node scripts/setup-backend.mjs --functions → only redeploy the Edge Functions
import { execSync } from 'node:child_process';
import fs from 'node:fs';
// CLI auth: the access token saved in .env.secrets (never committed)
if (!process.env.SUPABASE_ACCESS_TOKEN && fs.existsSync('.env.secrets')) {
  const t = fs.readFileSync('.env.secrets', 'utf8').match(/^SUPABASE_ACCESS_TOKEN=(.+)$/m);
  if (t) process.env.SUPABASE_ACCESS_TOKEN = t[1].trim();
}
import * as webpush from 'web-push';

const sh = (cmd, opts = {}) => execSync(cmd, { stdio: opts.capture ? 'pipe' : 'inherit', encoding: 'utf8', env: { ...process.env, SUPABASE_YES: '1' }, ...opts });
const step = t => console.log(`\n▶ ${t}`);
const sb = 'npx --yes supabase@latest';

const refFile = 'supabase/.temp/project-ref';
if (!fs.existsSync(refFile)) {
  console.error('المشروع مش مربوط. شغّل الأول:  npx supabase link --project-ref <ref>');
  process.exit(1);
}
const ref = fs.readFileSync(refFile, 'utf8').trim();
const url = `https://${ref}.supabase.co`;
const onlyFunctions = process.argv.includes('--functions');

function readEnv(file) {
  if (!fs.existsSync(file)) return {};
  return Object.fromEntries(fs.readFileSync(file, 'utf8').split(/\r?\n/).filter(l => /^\w+=/.test(l)).map(l => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]));
}
const writeEnv = (file, obj) => fs.writeFileSync(file, Object.entries(obj).map(([k, v]) => `${k}=${v}`).join('\n') + '\n');

const deployFunctions = () => {
  step('رفع الـ Edge Functions');
  sh(`${sb} functions deploy send-reminder --project-ref ${ref}`);
  sh(`${sb} functions deploy notification-action --no-verify-jwt --project-ref ${ref}`);
  sh(`${sb} functions deploy dispatch --no-verify-jwt --project-ref ${ref}`);
};

if (onlyFunctions) { deployFunctions(); process.exit(0); }

step('جلب مفاتيح المشروع');
const keys = JSON.parse(sh(`${sb} projects api-keys --project-ref ${ref} -o json`, { capture: true }));
const pick = name => keys.find(k => k.name === name)?.api_key;
const anon = pick('anon'), service = pick('service_role');
if (!anon || !service) { console.error('ماقدرتش أجيب المفاتيح', keys.map(k => k.name)); process.exit(1); }

step('مفاتيح الإشعارات (VAPID)');
const secrets = readEnv('.env.secrets');
if (!secrets.VAPID_PRIVATE_KEY) {
  const v = webpush.generateVAPIDKeys();
  secrets.VAPID_PUBLIC_KEY = v.publicKey; secrets.VAPID_PRIVATE_KEY = v.privateKey;
  console.log('اتعملت مفاتيح جديدة');
}
secrets.VAPID_SUBJECT ||= readEnv('.env').SITE_URL || url;
secrets.CRON_SECRET ||= [...crypto.getRandomValues(new Uint8Array(24))].map(b => b.toString(16).padStart(2, '0')).join('');
writeEnv('.env.secrets', secrets);

const env = readEnv('.env');
Object.assign(env, { VITE_SUPABASE_URL: url, VITE_SUPABASE_ANON_KEY: anon, VITE_VAPID_PUBLIC_KEY: secrets.VAPID_PUBLIC_KEY });
writeEnv('.env', env);
console.log('اتكتب .env');

step('رفع الداتابيز (migrations)');
sh(`${sb} db push --linked`);

step('أسرار الـ Functions');
const subject = secrets.VAPID_SUBJECT.startsWith('http') || secrets.VAPID_SUBJECT.startsWith('mailto:') ? secrets.VAPID_SUBJECT : `mailto:${secrets.VAPID_SUBJECT}`;
sh(`${sb} secrets set --project-ref ${ref} VAPID_PUBLIC_KEY=${secrets.VAPID_PUBLIC_KEY} VAPID_PRIVATE_KEY=${secrets.VAPID_PRIVATE_KEY} VAPID_SUBJECT=${subject} CRON_SECRET=${secrets.CRON_SECRET}`);

step('Vault (للمؤقت اللي بيشغّل dispatch كل دقيقة)');
const q = sql => sh(`${sb} db query --linked --yes "${sql.replace(/"/g, '\\"')}"`, { capture: true });
for (const [name, value] of [['project_url', url], ['service_role_key', service], ['cron_secret', secrets.CRON_SECRET]]) {
  q(`delete from vault.secrets where name = '${name}'; select vault.create_secret('${value}', '${name}');`);
}
console.log('تمام');

deployFunctions();
console.log('\n✔ الباك إند جاهز');
