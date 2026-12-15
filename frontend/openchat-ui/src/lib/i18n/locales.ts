// The library's strings in the OpenChat app's other locales (same keys as en.json), by the app's locale codes. Each
// loads only when the host asks for it, so a locale's strings are downloaded with that locale. This module doesn't
// import en.json, so a host can register these without bundling the English.
type Dict = { [k: string]: Dict | string };

const json = (m: { default: object }) => m.default as Dict;

export const loadMessages: Record<string, () => Promise<Dict>> = {
  ar: () => import('./ar.json').then(json),
  cn: () => import('./cn.json').then(json),
  de: () => import('./de.json').then(json),
  es: () => import('./es.json').then(json),
  fa: () => import('./fa.json').then(json),
  fr: () => import('./fr.json').then(json),
  hi: () => import('./hi.json').then(json),
  it: () => import('./it.json').then(json),
  iw: () => import('./iw.json').then(json),
  jp: () => import('./jp.json').then(json),
  pl: () => import('./pl.json').then(json),
  ru: () => import('./ru.json').then(json),
  uk: () => import('./uk.json').then(json),
  vi: () => import('./vi.json').then(json),
};
