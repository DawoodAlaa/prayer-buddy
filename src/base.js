/** The app may live under a sub-path (GitHub Pages: /prayer-buddy/). Routes inside the app stay "/remind" etc. */
export const BASE = import.meta.env.BASE_URL || '/';
/** App route or file → real URL path. url('/remind') → '/prayer-buddy/remind' */
export const url = (p = '/') => BASE + String(p).replace(/^\//, '');
/** Current real path → app route. '/prayer-buddy/remind' → '/remind' */
export const appPath = () => {
  const p = location.pathname.startsWith(BASE) ? location.pathname.slice(BASE.length) : location.pathname.replace(/^\//, '');
  return '/' + p.replace(/\/$/, '').replace(/index\.html$/, '');
};
