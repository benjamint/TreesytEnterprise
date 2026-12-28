'use client';
import { createContext, useContext } from 'react';
import * as f from './format';
import { dict, localPath, type Lang } from './i18n';

export const LangContext = createContext<Lang>('en');

/** The studio has no provider, so it always reads English. */
export function useI18n() {
  const lang = useContext(LangContext);
  return {
    lang, t: dict[lang],
    href: (path: string) => localPath(lang, path),
    duration: (m: number) => f.duration(m, lang),
    day: (d: string) => f.day(d, undefined, lang),
    longDay: (d: string) => f.longDay(d, lang),
    month: (d: string) => f.day(d, { month: 'long', year: 'numeric' }, lang),
  };
}
