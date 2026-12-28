import { describe, expect, it } from 'vitest';
import { seedAvailability, seedSettings, seedStyles } from './seed';
import { businessData, googleCode, homeText, homeTitle, styleData, styleText, styleTitle } from './seo';

const s = { ...seedSettings, name: 'Braids', area: ' Budapest ', address: 'Secret street 1', instagram: '@braids' };
const style = seedStyles[0];

describe('search results', () => {
  it('uses her wording per language, and automatic wording where it is blank', () => {
    expect(homeTitle(s, 'en')).toBe('Braids, Budapest: hair braiding, prices and booking');
    const mine = { ...s, seo: { title: 'Mine', text: ' ', hu: { text: 'Magyar' } } };
    expect([homeTitle(mine, 'en'), homeText(mine, 'hu')]).toEqual(['Mine', 'Magyar']);
    expect(homeTitle(mine, 'hu')).toBe('Braids, Budapest: hajfonás, árak és időpontfoglalás');
    expect(homeText(mine, 'en')).toMatch(/^Browse/);
    expect(styleTitle(style, { ...s, area: '' }, 'en')).toBe(style.name);
    expect(styleText({ ...style, summary: '' }, s, 'en')).toMatch(/^From .*\. Book online\.$/);
  });
  it('reads the code out of whatever Google gave', () => {
    const code = 'abcDEF-123_abcDEF-123_abcDEF';
    expect(googleCode(`<meta name="google-site-verification" content="${code}" />`)).toBe(code);
    expect(googleCode(` ${code} `)).toBe(code);
    expect(googleCode('')).toBe('');
    for (const bad of ['google123.html', '<meta name="x">', 'hello there']) expect(googleCode(bad), bad).toBeNull();
  });
  it('describes the business without the private address', () => {
    const b = businessData('https://x.test', s, seedAvailability, seedStyles, 'hu');
    expect(JSON.stringify(b)).not.toContain('Secret');
    expect(b).toMatchObject({ '@type': 'HairSalon', url: 'https://x.test/hu', address: { addressLocality: 'Budapest', addressCountry: 'HU' }, sameAs: ['https://www.instagram.com/braids'] });
    expect(b.openingHoursSpecification.length).toBe(seedAvailability.weekly.flat().length);
    expect(businessData('https://x.test', { ...s, area: '' }, seedAvailability, [], 'en')).not.toHaveProperty('address');
    expect(styleData('https://x.test', style, s, 'en')[0]).toMatchObject({ url: `https://x.test/styles/${style.slug}`, offers: { priceCurrency: 'HUF' } });
  });
});
