import type { Booking, Settings } from './types';

/** Shrinks a photo in the browser before it is stored. */
export async function readPhoto(file: File, max = 1000): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('That file is not a photo.');
  let bmp: ImageBitmap;
  try {
    bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new Error(`${file.name} could not be opened. Try a JPG or PNG.`);
  }
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close();
  return canvas.toDataURL('image/jpeg', 0.78);
}

export function download(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function icsFor(b: Booking, s: Settings) {
  const stamp = (m: number) => {
    const d = new Date(Date.parse(`${b.date}T00:00:00Z`) + m * 60_000);
    return d.toISOString().replace(/[-:]/g, '').slice(0, 15);
  };
  const esc = (t: string) => t.replace(/[\\;,]/g, '\\$&').replace(/\r?\n/g, '\\n');
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', `PRODID:-//${esc(s.name)}//Booking//EN`, 'BEGIN:VEVENT', `UID:${b.id}`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`,
    `DTSTART;TZID=${s.timeZone}:${stamp(b.start)}`, `DTEND;TZID=${s.timeZone}:${stamp(b.start + b.minutes)}`,
    `SUMMARY:${esc(`${b.styleName} at ${s.name}`)}`, `DESCRIPTION:${esc(`Booking ${b.ref}`)}`,
    ...(b.status === 'confirmed' && s.address ? [`LOCATION:${esc(s.address)}`] : []), 'END:VEVENT', 'END:VCALENDAR',
  ].join('\r\n');
}
