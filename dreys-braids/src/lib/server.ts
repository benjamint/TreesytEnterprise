import { cache } from 'react';
import { fetchCatalog } from './api';

/**
 * The catalog for pages and link previews, refreshed at most once a minute. If it can't be reached this throws, so
 * Next keeps serving the last good page instead of saving an error page over it.
 */
export const getCatalog = cache(() => fetchCatalog({ next: { revalidate: 60 } }));
