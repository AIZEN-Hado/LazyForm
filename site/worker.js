// Safari asks for a video in parts, and Cloudflare's file serving only sends whole files.
// This runs for the video alone; every other file is served without it.
export default {
  async fetch(request, env) {
    const whole = await env.ASSETS.fetch(new Request(request.url, { method: request.method }));
    if (whole.status !== 200) return whole;
    const headers = new Headers(whole.headers);
    headers.set('Accept-Ranges', 'bytes');
    const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get('Range') || '');
    if (request.method !== 'GET' || !range || (!range[1] && !range[2])) return new Response(whole.body, { headers });
    const file = await whole.arrayBuffer();
    const size = file.byteLength;
    // "bytes=100-200", "bytes=100-", or "bytes=-200" for the last 200
    const from = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
    const to = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
    if (from > to) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
    headers.set('Content-Range', `bytes ${from}-${to}/${size}`);
    headers.set('Content-Length', String(to - from + 1));
    return new Response(file.slice(from, to + 1), { status: 206, headers });
  },
};
