import { guard } from '@/lib/auth';
import { videoFor } from '@/lib/share-render/cards';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Animated promo cards as MP4 (H.264, 30 fps, 6 s), for Reels, TikTok, Shorts and X:
//   /api/marketing/video?<the same parameters as a promo card>
// for t = hook|launch|spotlight|cascade|number|quote. Always full size (preview is ignored).
// The first request takes a few seconds; after that it's kept on disk. Byte ranges are served,
// so Safari can play it in a <video>. Drawing happens in lib/share-render/cards.tsx + video.ts.

export async function GET(request: Request) {
  const denied = guard(request, { apiToken: 'marketing' });
  if (denied) return denied;
  const url = new URL(request.url);
  const video = await videoFor(url.searchParams);
  if (!video.ok) return new Response(video.message, { status: video.status });
  const headers: Record<string, string> = {
    'Content-Type': 'video/mp4',
    ETag: video.etag,
    'Accept-Ranges': 'bytes',
    'Cache-Control': video.current ? 'private, max-age=31536000, immutable' : 'private, no-cache',
  };
  if (url.searchParams.get('download') === '1') headers['Content-Disposition'] = `attachment; filename="${url.searchParams.get('t')}-${url.searchParams.get('format') ?? '4x5'}.mp4"`;
  if (request.headers.get('if-none-match') === video.etag) return new Response(null, { status: 304, headers });
  let mp4: Buffer | null;
  try {
    mp4 = await video.mp4();
  } catch (err) {
    console.error('[marketing] video failed:', (err as Error).message);
    return new Response((err as Error).message, { status: 500 });
  }
  if (!mp4) return new Response('Unknown app', { status: 404 });
  const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get('range') ?? '');
  if (range && (range[1] || range[2])) {
    const size = mp4.length;
    const start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
    const end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
    if (start >= size || start > end) return new Response(null, { status: 416, headers: { ...headers, 'Content-Range': `bytes */${size}` } });
    return new Response(new Uint8Array(mp4.subarray(start, end + 1)), {
      status: 206,
      headers: { ...headers, 'Content-Range': `bytes ${start}-${end}/${size}`, 'Content-Length': String(end - start + 1) },
    });
  }
  return new Response(new Uint8Array(mp4), { headers: { ...headers, 'Content-Length': String(mp4.length) } });
}
