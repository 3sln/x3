// A Range answer from bytes on this device: what a media element asks for while it seeks through a downloaded file.
// One range per request (`bytes=a-b`, `bytes=a-`, `bytes=-n`); anything else gets the whole file.
export function rangeResponse(blob, range, type = blob.type || 'application/octet-stream') {
  const size = blob.size, m = range && /^bytes=(\d*)-(\d*)$/.exec(range.trim());
  if (!m || (m[1] === '' && m[2] === '')) return new Response(blob, {status: 200, headers: {'content-type': type, 'content-length': String(size), 'accept-ranges': 'bytes'}});
  const start = m[1] === '' ? Math.max(0, size - Number(m[2])) : Number(m[1]);
  const end = m[1] === '' || m[2] === '' ? size - 1 : Math.min(Number(m[2]), size - 1);
  if (start >= size || start > end) return new Response(null, {status: 416, headers: {'content-range': `bytes */${size}`}});
  return new Response(blob.slice(start, end + 1), {
    status: 206,
    headers: {'content-type': type, 'content-length': String(end - start + 1), 'content-range': `bytes ${start}-${end}/${size}`, 'accept-ranges': 'bytes'},
  });
}
