-- Prayer-time alert settings: { "on": { "fajr": true, ... }, "sound": true }
alter table public.profiles add column adhan jsonb not null
  default '{"on":{"fajr":true,"dhuhr":true,"asr":true,"maghrib":true,"isha":true},"sound":true}';
