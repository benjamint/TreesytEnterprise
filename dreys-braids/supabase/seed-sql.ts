import { seedAddOns, seedAvailability, seedCategories, seedSettings, seedStyles } from '../src/lib/seed';

const q = (v: unknown): string =>
  v === undefined || v === null ? 'null'
    : typeof v === 'number' || typeof v === 'boolean' ? String(v)
      : typeof v === 'string' ? `'${v.replace(/'/g, "''")}'`
        : `${q(JSON.stringify(v))}::jsonb`;
const list = (v: string[]) => (v.length ? `array[${v.map(q).join(', ')}]` : `'{}'`);
const rows = (table: string, cols: string, values: string[][]) =>
  `insert into public.${table} (${cols}) values\n${values.map((v) => `  (${v.join(', ')})`).join(',\n')}\non conflict do nothing;\n`;

/** The sample catalog as SQL. seed.sql is written from this by src/lib/db.test.ts (`npx vitest run -u`). */
export const seedSql = () => [
  '-- Written from src/lib/seed.ts. Sample prices and times, to be edited in the studio.\n',
  rows('studio', 'settings, availability', [[q(seedSettings), q(seedAvailability)]]),
  rows('categories', 'id, slug, name, blurb, hu, position', seedCategories.map((c, i) => [q(c.id), q(c.slug), q(c.name), q(c.blurb), q(c.hu), q(i)])),
  rows('add_ons', 'id, name, price, minutes, hu, position', seedAddOns.map((a, i) => [q(a.id), q(a.name), q(a.price), q(a.minutes), q(a.hu), q(i)])),
  rows('styles', 'id, slug, name, category_id, summary, description, base_price, base_minutes, sizes, lengths, add_on_ids, hair_included, hair_note, prep, photos, pattern, tone, live, featured, hu, position',
    seedStyles.map((s, i) => [q(s.id), q(s.slug), q(s.name), q(s.categoryId), q(s.summary), q(s.description), q(s.basePrice), q(s.baseMinutes), q(s.sizes), q(s.lengths),
      list(s.addOnIds), q(s.hairIncluded), q(s.hairNote), q(s.prep), list(s.photos), q(s.pattern), q(s.tone), q(s.live), q(s.featured), q(s.hu), q(i)])),
].join('\n');
