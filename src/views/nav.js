import { url } from '../base.js';
import { icon, g } from '../util.js';
import { store } from '../store.js';

const NAV = () => [
  { path: '/', label: 'الرئيسية', icon: 'i-home', iconOn: 'i-home-fill' },
  { path: '/remind', label: 'التذكير', icon: 'i-bell', iconOn: 'i-bell' },
  { path: '/habits', label: 'عاداتي', icon: 'i-target', iconOn: 'i-target-fill' },
  { path: '/stats', label: 'الإحصائيات', icon: 'i-chart', iconOn: 'i-chart' },
  { path: '/pair', label: g('صاحبي', 'صاحبتي', store.female), icon: 'i-users', iconOn: 'i-users-fill' },
];

export const nav = active => `<nav class="nav">${NAV().map(n =>
  `<a href="${url(n.path)}" data-go="${n.path}" class="${n.path === active ? 'active' : ''}" ${n.path === active ? 'aria-current="page"' : ''}>${icon(n.path === active ? n.iconOn : n.icon, 22)}${n.label}</a>`
).join('')}</nav>`;

/** Segmented tabs with a sliding indicator. items: [[key, label]] */
export const tabs = (items, active, style = '') => {
  const i = Math.max(0, items.findIndex(([k]) => k === active));
  return `<div class="tabs" role="tablist" style="--n:${items.length};--i:${i};${style}"><span class="ind" aria-hidden="true"></span>${
    items.map(([k, l]) => `<button class="${k === active ? 'on' : ''}" data-tab="${k}" role="tab" aria-selected="${k === active}">${l}</button>`).join('')}</div>`;
};
