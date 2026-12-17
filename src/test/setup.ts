import { loadLanguage } from '@/i18n';

// The app fetches French on demand; tests that check French text need it up front.
await loadLanguage('fr');
