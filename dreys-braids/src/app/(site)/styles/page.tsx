import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Catalog } from '@/components/catalog';
import { Loading } from '@/components/ui';

export const metadata: Metadata = { title: 'Styles and prices' };
export default function Page() { return <Suspense fallback={<Loading />}><Catalog /></Suspense>; }
