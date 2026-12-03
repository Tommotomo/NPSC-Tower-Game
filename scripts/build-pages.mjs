import { createCipheriv, pbkdf2Sync, randomBytes } from 'node:crypto';
import { copyFile, lstat, mkdir, readFile, readdir, realpath, writeFile } from 'node:fs/promises';
import { basename, dirname, extname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const [inputArg, outputArg, title, baseArg = ''] = process.argv.slice(2);
if (!inputArg || !outputArg || !title) {
  throw new Error('Usage: node scripts/build-pages.mjs <input> <new output directory> <site title> [Pages base path]');
}
const pin = process.env.SITE_PIN;
if (!pin) throw new Error('Set the SITE_PIN repository secret before publishing.');
const base = baseArg.replace(/\/$/, '');
if (base && (!/^\/[a-z0-9._~-]+(\/[a-z0-9._~-]+)*$/i.test(base) ||
    base.split('/').some(part => part === '.' || part === '..'))) {
  throw new Error('Invalid Pages base path.');
}
const input = await realpath(inputArg);
if (!(await lstat(join(input, 'index.html'))).isFile()) throw new Error('Missing input index.html.');
const output = join(await realpath(dirname(resolve(outputArg))), basename(resolve(outputArg)));
const delta = relative(input, output);
if (!delta || (!isAbsolute(delta) && delta !== '..' && !delta.startsWith('..' + sep))) {
  throw new Error('Output must be outside the input directory.');
}
// Refuse to reuse an output directory: stale unencrypted files must never enter the artifact.
await mkdir(output);
const blobDir = 'access-content';
await mkdir(join(output, blobDir));

const templates = fileURLToPath(new URL('./pages/', import.meta.url));
const reserved = new Set([blobDir, 'access-config.json', 'access-worker.js', 'access-gate.js', 'access-gate.css']);
const gateImages = new Set(['assets/favicon.png', 'assets/icon.png']);
const omit = new Set(['CNAME', '_headers', '_redirects', '_routes.json', '_worker.js']);
const types = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json', '.txt': 'text/plain; charset=utf-8',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.ico': 'image/x-icon',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.otf': 'font/otf',
  '.zip': 'application/zip', '.pdf': 'application/pdf', '.wasm': 'application/wasm',
};

function encrypt(value, key, iv, path) {
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  if (path) cipher.setAAD(Buffer.from(path, 'utf8'));
  return Buffer.concat([cipher.update(value), cipher.final(), cipher.getAuthTag()]);
}

const key = randomBytes(32);
const files = Object.create(null);
async function encryptDirectory(dir, prefix) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.') || omit.has(entry.name)) continue;
    const path = prefix + entry.name;
    if (reserved.has(path)) throw new Error('Reserved public path: ' + path);
    const source = join(dir, entry.name);
    if (entry.isDirectory()) {
      await encryptDirectory(source, path + '/');
    } else if (entry.isFile()) {
      if (gateImages.delete(path)) {
        const destination = join(output, path);
        await mkdir(dirname(destination), {recursive:true});
        await copyFile(source, destination);
        continue;
      }
      const data = await readFile(source);
      // Encrypting first makes HTTP compression ineffective. Compress text
      // before sealing it, then restore the original bytes in the worker.
      const compressed = /\.(?:html|css|m?js|json|svg|txt)$/iu.test(path) && data.length > 1024
        ? gzipSync(data,{level:9}) : data;
      const zipped = compressed.length < data.length;
      const iv = randomBytes(12);
      const blob = blobDir + '/' + randomBytes(16).toString('hex') + '.bin';
      await writeFile(join(output, blob), Buffer.concat([iv, encrypt(zipped ? compressed : data, key, iv, path)]), { flag: 'wx' });
      files[path] = { blob, type: types[extname(path).toLowerCase()] || 'application/octet-stream', size: data.length,
        storedSize:(zipped ? compressed.length : data.length)+28,
        ...(zipped ? {encoding:'gzip'} : {}) };
    } else {
      throw new Error('Expected a regular site file or directory: ' + path);
    }
  }
}
await encryptDirectory(input, '');
if (gateImages.size) throw new Error('Missing gate image: ' + [...gateImages].join(', '));

const id = randomBytes(16).toString('hex');
const salt = randomBytes(16);
const iv = randomBytes(12);
const iterations = 600000;
const wrapKey = pbkdf2Sync(pin, salt, iterations, 32, 'sha256');
const manifest = Buffer.from(JSON.stringify({ key: key.toString('base64'), files }), 'utf8');
const sealed = encrypt(manifest, wrapKey, iv).toString('base64');
const config = { version: 1, id, salt: salt.toString('base64'), iterations, iv: iv.toString('base64'), sealed };
await writeFile(join(output, 'access-config.json'), JSON.stringify(config));

const htmlTitle = title.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const html = [
  '<!doctype html>',
  '<html lang="ko"><head>',
  '<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">',
  '<meta name="referrer" content="no-referrer"><title>' + htmlTitle + ' · 비밀번호 입력</title>',
  '<link rel="icon" type="image/png" href="' + base + '/assets/favicon.png?v=' + id + '">',
  '<link rel="apple-touch-icon" href="' + base + '/assets/icon.png?v=' + id + '">',
  '<link rel="stylesheet" href="' + base + '/access-gate.css?v=' + id + '">',
  '<script defer src="' + base + '/access-gate.js?v=' + id + '"></script>',
  '</head><body><main>',
  '<h1><img src="' + base + '/assets/icon.png?v=' + id + '" width="40" height="40" alt="">' + htmlTitle + '</h1>',
  '<p>페이지를 열려면 비밀번호를 입력하세요.</p>',
  '<form id="access-form" method="post">',
  '<label for="access-pin">비밀번호</label>',
  '<input id="access-pin" type="password" autocomplete="current-password" aria-describedby="access-status" required>',
  '<button id="access-submit" type="submit" disabled>열기</button></form>',
  '<p id="access-status" role="status" aria-live="polite"></p>',
  '<noscript>이 페이지를 열려면 브라우저에서 자바스크립트를 켜세요.</noscript>',
  '</main></body></html>',
].join('\n');
const worker = await readFile(join(templates, 'worker.js'), 'utf8');
await Promise.all([
  writeFile(join(output, 'index.html'), html),
  writeFile(join(output, '404.html'), html),
  writeFile(join(output, 'access-worker.js'), worker + '\n// Release ' + id + '\n'),
  copyFile(join(templates, 'gate.js'), join(output, 'access-gate.js')),
  copyFile(join(templates, 'gate.css'), join(output, 'access-gate.css')),
]);
