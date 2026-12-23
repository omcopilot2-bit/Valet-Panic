// Loopback-only playtest. Expose game modules and assets, never project metadata.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';

const root = new URL('../', import.meta.url);
const types = { '.js':'text/javascript', '.html':'text/html', '.css':'text/css', '.svg':'image/svg+xml',
  '.png':'image/png', '.webp':'image/webp', '.woff2':'font/woff2', '.mp3':'audio/mpeg', '.ogg':'audio/ogg' };
const server = createServer(async (req,res) => {
  try {
    const path = decodeURIComponent(new URL(req.url,'http://localhost').pathname);
    const name = path === '/' ? 'index.html' : path.slice(1);
    if (!/^(index\.html|[a-z-]+\.js|assets\/[a-zA-Z0-9_./ -]+)$/.test(name) || name.includes('..')) {
      return res.writeHead(404).end();
    }
    const file = new URL(name,root);
    const data = await readFile(file);
    res.writeHead(200,{'Content-Type':types[extname(name)] || 'application/octet-stream','Cache-Control':'no-cache'});
    res.end(data);
  } catch { res.writeHead(404).end(); }
});
server.listen(5182,'127.0.0.1',()=>console.log('Valet Panic · http://127.0.0.1:5182/'));
