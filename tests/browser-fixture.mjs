// Run with playwright-core installed and Chrome available.
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const projectRoot = new URL('../', import.meta.url);
export async function launchTest(base = projectRoot) {
  const server = createServer(async (req, res) => {
    const path = new URL(req.url, 'http://localhost').pathname;
    const file = new URL(path === '/' ? 'index.html' : path.slice(1), base);
    if (!file.href.startsWith(base.href)) return res.writeHead(403).end();
    try {
      const data = await readFile(file);
      res.setHeader('Content-Type', ({ '.js':'text/javascript', '.html':'text/html', '.css':'text/css', '.svg':'image/svg+xml' })[extname(file.pathname)] || 'application/octet-stream');
      res.end(data);
    } catch { res.writeHead(404).end(); }
  });
  const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const url = 'http://127.0.0.1:' + server.address().port;
  return { browser, url, close: async () => { await browser.close(); server.close(); } };
}
