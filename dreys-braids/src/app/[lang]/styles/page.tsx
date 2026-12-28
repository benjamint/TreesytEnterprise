import { Suspense } from 'react';
import { Catalog, CatalogView } from '@/components/catalog';
import { pageMeta } from '@/lib/meta';

export const generateMetadata = ({ params }: { params: Promise<{ lang: string }> }) => pageMeta(params, 'styles', '/styles');
/** The page is built without its address options, so search engines get the full list and category links refine it. */
export default function Page() { return <Suspense fallback={<CatalogView category="" />}><Catalog /></Suspense>; }
