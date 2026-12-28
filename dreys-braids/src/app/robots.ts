import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/meta';

/** Private pages carry "noindex" instead of being blocked here, because Google has to open a page to see that. */
export default function robots(): MetadataRoute.Robots { return { rules: { userAgent: '*', allow: '/' }, sitemap: `${SITE_URL}/sitemap.xml` }; }
