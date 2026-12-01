// tiny static server with range support: node serve.js [port]
const http = require('http'), fs = require('fs'), path = require('path');
const root = __dirname, port = +process.argv[2] || 5577;
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp4': 'video/mp4', '.webm': 'video/webm', '.svg': 'image/svg+xml' };
process.on('uncaughtException', e => console.error('error:', e.message));   // never die on a bad request
http.createServer((req, res) => {
  try {
    let p = decodeURIComponent(req.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
    const f = path.join(root, path.normalize(p));
    if (!f.startsWith(root)) { res.writeHead(403); return res.end(); }
    fs.stat(f, (err, st) => {
      if (err || !st.isFile()) { res.writeHead(404); return res.end('not found'); }
      const type = types[path.extname(f).toLowerCase()] || 'application/octet-stream';
      const size = st.size, range = req.headers.range;
      const send = (code, headers, opts) => { res.writeHead(code, headers); const s = fs.createReadStream(f, opts); s.on('error', () => res.destroy()); s.pipe(res); };
      if (range && size > 0) {
        const m = /bytes=(\d*)-(\d*)/.exec(range) || [];
        let start = m[1] ? +m[1] : 0, end = m[2] ? +m[2] : size - 1;
        if (!m[1] && m[2]) { start = Math.max(0, size - +m[2]); end = size - 1; }
        end = Math.min(end, size - 1);
        if (start > end || start >= size) { res.writeHead(416, { 'Content-Range': `bytes */${size}` }); return res.end(); }
        return send(206, { 'Content-Type': type, 'Content-Range': `bytes ${start}-${end}/${size}`, 'Accept-Ranges': 'bytes', 'Content-Length': end - start + 1, 'Cache-Control': 'no-cache' }, { start, end });
      }
      send(200, { 'Content-Type': type, 'Content-Length': size, 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-cache' });
    });
  } catch (e) { try { res.writeHead(500); res.end(); } catch (_) {} }
}).listen(port, () => console.log('http://localhost:' + port + '/'));
