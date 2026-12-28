import { Suspense } from 'react';
import { Catalog } from '@/components/catalog';
import { Loading } from '@/components/ui';
import { pageMeta } from '@/lib/meta';

export const generateMetadata = ({ params }: { params: Promise<{ lang: string }> }) => pageMeta(params, 'styles', '/styles');
export default function Page() { return <Suspense fallback={<Loading />}><Catalog /></Suspense>; }
