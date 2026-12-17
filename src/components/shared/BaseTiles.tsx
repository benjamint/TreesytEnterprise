import { TileLayer } from 'react-leaflet';
import { useSessionStore } from '@/stores/sessionStore';

const ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

/**
 * Base map from OpenStreetMap (no API key needed). The tiles are muted with a CSS filter (see
 * `.base-tiles` in index.css): soft grey in light mode, dark grey in dark mode, so data points stand out.
 */
export function BaseTiles() {
  const theme = useSessionStore((s) => s.theme);
  return <TileLayer key={theme} url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" maxZoom={19} attribution={ATTRIBUTION} className={theme === 'dark' ? 'base-tiles base-tiles-dark' : 'base-tiles'} />;
}
