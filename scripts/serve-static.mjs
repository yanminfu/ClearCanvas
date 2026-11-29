import {createServer} from 'node:http';
import {readFile, stat} from 'node:fs/promises';
import {extname, join, normalize, sep} from 'node:path';

const root = normalize('out');
const basePath = process.env.NEXT_PUBLIC_BASE_PATH || '';
const port = Number(process.env.PORT || 8081);
const types = {'.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.png': 'image/png'};

createServer(async (req, res) => {
  const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  try {
    if (!pathname.startsWith(basePath)) throw new Error('outside base path');
    let file = normalize(join(root, pathname.slice(basePath.length)));
    if (!file.startsWith(root + sep) && file !== root) throw new Error('bad path');
    if ((await stat(file)).isDirectory()) file = join(file, 'index.html');
    res.writeHead(200, {'Content-Type': types[extname(file)] || 'application/octet-stream'});
    res.end(await readFile(file));
  } catch {
    try {
      res.writeHead(404, {'Content-Type': 'text/html; charset=utf-8'});
      res.end(await readFile(join(root, '404.html')));
    } catch {
      res.writeHead(404).end('not found');
    }
  }
}).listen(port, () => console.log(`Serving out/ at http://localhost:${port}${basePath || '/'}`));
