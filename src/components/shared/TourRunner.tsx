import { lazy, Suspense, type ComponentProps } from 'react';
import type Joyride from 'react-joyride';

// react-joyride (with its positioning libraries) is about 200 KB; it loads the first time someone starts a tour.
const LazyJoyride = lazy(() => import('react-joyride'));

/** Tour finished or skipped (react-joyride's STATUS values, without importing the library up front). */
export const tourEnded = (status: string) => status === 'finished' || status === 'skipped';

/** react-joyride, loaded on demand. Render it only while a tour runs. */
export function TourRunner(props: ComponentProps<typeof Joyride>) {
  return <Suspense fallback={null}><LazyJoyride {...props} /></Suspense>;
}
