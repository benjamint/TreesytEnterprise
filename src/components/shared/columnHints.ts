import { useMemo } from 'react';
import i18n from '@/i18n';
import { useLang, useT, useTerms } from '@/stores/hooks';

type Tree = { [k: string]: string | Tree };

function leaves(o: Tree, prefix = ''): string[] {
  return Object.entries(o).flatMap(([k, v]) => (typeof v === 'string' ? [`${prefix}${k}`] : leaves(v, `${prefix}${k}.`)));
}

/**
 * Plain-language explanations for table column headers.
 *
 * `colHint.<key>` explains the header whose label is `t('<key>')` (for example `colHint.land.treeCode`
 * explains the "Tree code" column), and `colHint.term.<name>` explains a header that shows a company
 * term such as "Agent". Lookup is by the label the person sees, so every table that uses the label
 * gets the explanation without wiring each column. A column can also pass its own `meta.hint`.
 */
export function useColumnHint(): (label: string) => string | undefined {
  const { t } = useT();
  const lang = useLang();
  const terms = useTerms();
  return useMemo(() => {
    const bundle = (i18n.getResourceBundle(lang, 'translation') ?? i18n.getResourceBundle('en', 'translation')) as { colHint?: Tree };
    const map = new Map<string, string>();
    for (const path of leaves(bundle.colHint ?? {})) {
      const label = path.startsWith('term.') ? terms[path.slice(5) as keyof typeof terms] : t(path);
      if (typeof label !== 'string' || !label || label === path) continue;
      const key = label.trim().toLowerCase();
      if (!map.has(key)) map.set(key, t(`colHint.${path}`));
    }
    return (label: string) => map.get(label.trim().toLowerCase());
  }, [t, lang, terms]);
}
