// Builds the combat preview (dist/combat-preview.html and its frame) as one
// self-contained HTML file that opens by double-click, with no server.
//   node scripts/build-combat-preview.mjs [output.html]
// Code and styles are bundled with esbuild; fonts and images become data URIs.
import {readFile, readdir, writeFile} from 'node:fs/promises';
import {dirname, extname, join, relative, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const dist = join(root,'dist');
const output = resolve(process.argv[2] || 'combat-preview-standalone.html');
const binary = {'.woff2':'dataurl','.woff':'dataurl','.png':'dataurl','.webp':'dataurl','.svg':'dataurl'};
const mime = {'.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml'};

async function bundle(kind,contents) {
  const result = await build({
    stdin:{contents,resolveDir:dist,loader:kind},bundle:true,minify:true,write:false,
    format:kind === 'js' ? 'iife' : undefined,target:['es2022'],charset:'utf8',loader:binary,logLevel:'warning',
  });
  return result.outputFiles[0].text;
}

const links = html => [...html.matchAll(/<link\b[^>]*rel="stylesheet"[^>]*href="\.\/([^"]+)"/gu)].map(match=>match[1]);
const modules = html => [...html.matchAll(/<script\b[^>]*type="module"[^>]*src="\.\/([^"]+)"/gu)].map(match=>match[1]);
const imports = (kind,paths) => paths.map(path=>(kind === 'css' ? '@import ' : 'import ')+JSON.stringify('./'+path)+';').join('\n');
// Text placed inside an inline <script> must not close it early.
const inline = text => text.replace(/<\/script/giu,'<\\/script').replace(/<!--/gu,'<\\!--');

const frameSource = await readFile(join(dist,'combat-preview-frame.html'),'utf8');
const shellSource = await readFile(join(dist,'combat-preview.html'),'utf8');
// Several stylesheets declare faces from the same font files. Each large file
// is stored once in the payload and the page turns it into a blob: URL.
const blobs = [];
const shareLarge = css => css.replace(/url\((["']?)(data:[^)"']{20000,})\1\)/gu,(match,quote,data)=>{
  let index = blobs.indexOf(data);
  if (index < 0) index = blobs.push(data)-1;
  return 'url(__BLOB_'+index+'__)';
});
const frameCss = shareLarge(await bundle('css',imports('css',links(frameSource))));
const frameJs = await bundle('js',imports('js',modules(frameSource)));
const shellCss = await bundle('css',imports('css',links(shellSource)));
const shellJs = await bundle('js',imports('js',modules(shellSource)));
const themeInit = await readFile(join(dist,'ui','theme-init.js'),'utf8');

// Images the tower scene names by path at run time: floor banners, item and
// coin icons, the emblem. Town pictures and portraits are not on this screen.
const assets = {};
async function collect(path) {
  const info = await readdir(join(dist,path),{withFileTypes:true}).catch(()=>null);
  if (info) { for (const entry of info) await collect(path+'/'+entry.name); return; }
  const type = mime[extname(path).toLowerCase()];
  if (type) assets[path] = 'data:'+type+';base64,'+(await readFile(join(dist,path))).toString('base64');
}
for (const path of ['assets/headers','assets/portraits-cutout','assets/field-kit','assets/equipment','assets/icon.png','assets/potion.png','assets/favicon.png']) await collect(path);

const body = frameSource.slice(frameSource.indexOf('<body>')+6,frameSource.indexOf('</body>'))
  .replace(/<script\b[^>]*><\/script>/gu,'').trim();
const frameHTML = '<!doctype html><html lang="ko" data-skin="field"><head><meta charset="utf-8">'+
  '<meta name="viewport" content="width=device-width, initial-scale=1"><meta name="theme-color" content="#0f1114">'+
  '<script>'+inline(themeInit)+'</script><style>'+frameCss+'</style></head><body>'+body+
  '<!--frame-boot--><script>'+inline(frameJs)+'</script></body></html>';

const payload = JSON.stringify({frameHTML,assets,blobs}).replace(/</gu,'\\u003c');
const shellBody = shellSource.slice(shellSource.indexOf('<body>')+6,shellSource.indexOf('</body>'))
  .replace(/<script\b[^>]*><\/script>/gu,'').trim();
const html = '<!doctype html>\n<html lang="ko">\n<head>\n<meta charset="utf-8">\n'+
  '<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>전투 화면 미리보기 · NPSC 탑 등반</title>\n'+
  '<link rel="icon" href="'+(assets['assets/favicon.png'] || '')+'">\n<style>'+shellCss+'</style>\n</head>\n<body>\n'+shellBody+
  '\n<script>window.__combatPreviewStandalone='+payload+';</script>\n<script>'+inline(shellJs)+'</script>\n</body>\n</html>\n';
await writeFile(output,html);
console.log(relative(process.cwd(),output)+' · '+(Buffer.byteLength(html)/1048576).toFixed(1)+' MB');
