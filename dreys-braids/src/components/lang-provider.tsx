'use client';
import { useEffect } from 'react';
import type { Lang } from '@/lib/i18n';
import { LangContext } from '@/lib/use-i18n';

export function LangProvider({ lang, children }: { lang: Lang; children: React.ReactNode }) {
  useEffect(() => { document.documentElement.lang = lang; return () => { document.documentElement.lang = 'en'; }; }, [lang]);
  return <LangContext value={lang}>{children}</LangContext>;
}
