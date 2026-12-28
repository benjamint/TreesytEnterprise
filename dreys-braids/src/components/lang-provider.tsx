'use client';
import type { Lang } from '@/lib/i18n';
import { LangContext } from '@/lib/use-i18n';

export function LangProvider({ lang, children }: { lang: Lang; children: React.ReactNode }) {
  return <LangContext value={lang}>{children}</LangContext>;
}
