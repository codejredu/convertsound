// המרת קול גולמי (PCM) לקובץ MP3 בתוך הדפדפן
import { Mp3Encoder } from '@breezystack/lamejs';

export async function pcmToMp3(samples, rate, onProgress) {
  const encoder = new Mp3Encoder(1, rate, 96);
  const BLOCK = 1152;
  const out = [];
  for (let i = 0, n = 0; i < samples.length; i += BLOCK, n++) {
    const buf = encoder.encodeBuffer(samples.subarray(i, i + BLOCK));
    if (buf.length) out.push(new Uint8Array(buf));
    if (n % 400 === 0) {
      onProgress?.(Math.round((i / samples.length) * 100));
      await new Promise((r) => setTimeout(r)); // לא לתקוע את הדף בהמרה ארוכה
    }
  }
  const end = encoder.flush();
  if (end.length) out.push(new Uint8Array(end));
  return new Blob(out, { type: 'audio/mpeg' });
}

export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
