import {createHash} from 'node:crypto';
import {readFile, readdir, writeFile} from 'node:fs/promises';
import {join, posix, sep} from 'node:path';

// GitHub Pages can keep an older module fresh after its importing HTML changes.
// Give the whole first-party module and stylesheet graph one content-based cache key.
export async function versionClient(dir) {
  const paths = (await readdir(dir,{recursive:true})).map(path => path.split(sep).join('/'))
    .filter(path => /\.(?:html|css|m?js)$/u.test(path) && !path.split('/').includes('vendor')).sort();
  const files = new Map(await Promise.all(paths.map(async path => [path,await readFile(join(dir,path),'utf8')])));
  const hash = createHash('sha256');
  for (const [path,source] of files) hash.update(path).update('\0').update(source).update('\0');
  const release = hash.digest('hex').slice(0,12);

  function version(path, reference) {
    const [,resource,query,fragment] = /^([^?#]*)(\?[^#]*)?(#.*)?$/u.exec(reference);
    if (/^(?:[\w+.-]+:|\/\/)/u.test(resource) || !/\.(?:css|m?js)$/u.test(resource)) return reference;
    if (/\.m?js$/u.test(path) && !/^(?:\.\.?\/|\/)/u.test(resource)) return reference;
    const target = resource.startsWith('/') ? resource.slice(1) : posix.join(posix.dirname(path),resource);
    if (!files.has(target)) return reference;
    return resource+(query ? query+'&' : '?')+'v='+release+(fragment || '');
  }

  await Promise.all([...files].map(async ([path,source]) => {
    const quoted = (match,prefix,quote,reference) => prefix+quote+version(path,reference)+quote;
    let output;
    if (path.endsWith('.html')) {
      output = source.replace(/<(?:script|link)\b[^>]*>/giu,tag =>
        tag.replace(/(\b(?:src|href)\s*=\s*)(["'])([^"']+)\2/giu,quoted));
    } else if (path.endsWith('.css')) {
      output = source.replace(/(@import\s+(?:url\(\s*)?)(["']?)([^\s"');]+)\2/giu,quoted);
    } else {
      // Covers imports, re-exports, side-effect imports and literal dynamic imports.
      output = source.replace(/(\b(?:from\s*|import\s*(?:\(\s*)?))(["'])([^"'\r\n]+)\2/gu,quoted);
    }
    if (output !== source) await writeFile(join(dir,path),output);
  }));
  return release;
}
