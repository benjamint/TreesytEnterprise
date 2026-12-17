import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from './en.json';
import { DEFAULT_TERMS, termVariables } from '@/engines/terminology';

/**
 * i18next with EN/FR. Company terminology is injected as `{{term.*}}` default variables (PRD 8.10).
 *
 * English ships with the app (it is also the fallback). French is a separate file fetched when the
 * language switches to French, or in the background once the app is idle, so English users don't
 * download it before the first page shows. Components re-render when it arrives.
 */
void i18n.use(initReactI18next).init({
  resources: { en: { translation: en } },
  partialBundledLanguages: true,
  lng: 'en',
  fallbackLng: 'en',
  interpolation: { escapeValue: false, defaultVariables: termVariables(DEFAULT_TERMS.en) },
  react: { bindI18n: 'languageChanged loaded', bindI18nStore: 'added' },
  returnNull: false,
  showSupportNotice: false,
});

const loaders: Record<string, () => Promise<{ default: Record<string, unknown> }>> = { fr: () => import('./fr.json') };
const pending = new Map<string, Promise<void>>();

/** Fetches a language's strings once; resolves straight away for English or one already loaded. */
export function loadLanguage(lang: string): Promise<void> {
  if (!loaders[lang] || i18n.hasResourceBundle(lang, 'translation')) return Promise.resolve();
  if (!pending.has(lang)) {
    pending.set(lang, loaders[lang]!().then((m) => { i18n.addResourceBundle(lang, 'translation', m.default, true, true); }).catch(() => { pending.delete(lang); }));
  }
  return pending.get(lang)!;
}

// Any switch to a language that isn't loaded yet fetches it (English shows until it arrives).
i18n.on('languageChanged', (lang) => { void loadLanguage(lang); });

/** Loads the other languages when the browser is idle: emails and messages can go out in a recipient's language. */
export function preloadLanguages() {
  const run = () => Object.keys(loaders).forEach((l) => void loadLanguage(l));
  if (typeof window !== 'undefined' && 'requestIdleCallback' in window) window.requestIdleCallback(run, { timeout: 4000 });
  else setTimeout(run, 2000);
}

export default i18n;
