import {readFile, readdir, writeFile} from 'node:fs/promises';
import {basename, join, posix, relative, resolve, sep} from 'node:path';
import {build} from 'esbuild';

const slash = path => path.split(sep).join('/');
const attr = (tag, name) => new RegExp('\\b'+name+'\\s*=\\s*(["\'])(.*?)\\1','iu').exec(tag)?.[2];
const local = value => value && !/^(?:[\w+.-]+:|\/\/|#)/u.test(value);

// Build each document's ordered styles and module scripts as entries. esbuild's
// hashes include imported chunks, so edits invalidate only affected dependency
// trees. Source files remain available for the design guide and optional CSS.
export async function versionClient(directory) {
  const dir = resolve(directory);
  const paths = (await readdir(dir)).filter(path => path.endsWith('.html')).sort();
  const pages = [];
  const virtual = new Map();
  const entries = [];
  const classics = new Set();
  for (const path of paths) {
    const source = await readFile(join(dir,path),'utf8');
    const styles = [...source.matchAll(/<link\b[^>]*>/giu)]
      .filter(([tag])=>attr(tag,'rel') === 'stylesheet' && local(attr(tag,'href')));
    const scripts = [...source.matchAll(/<script\b[^>]*>\s*<\/script>/giu)]
      .filter(([tag])=>local(attr(tag,'src')));
    const modules = scripts.filter(([tag])=>attr(tag,'type') === 'module');
    const classic = scripts.filter(([tag])=>attr(tag,'type') !== 'module');
    const name = basename(path,'.html');
    for (const [kind,matches,attribute] of [['css',styles,'href'],['js',modules,'src']]) {
      if (!matches.length) continue;
      const id = 'page:'+name+'.'+kind;
      virtual.set(id,{loader:kind,contents:matches.map(([tag])=>
        (kind === 'css' ? '@import ' : 'import ')+JSON.stringify('./'+attr(tag,attribute).replace(/^\.\//u,''))+';').join('\n')});
      entries.push({in:id,out:name});
    }
    for (const [tag] of classic) classics.add(attr(tag,'src'));
    pages.push({path,source,name,styles,modules,classic});
  }
  const options = {
    absWorkingDir:dir,outdir:join(dir,'bundles'),bundle:true,minify:true,
    target:['es2022'],charset:'utf8',metafile:true,legalComments:'linked',
    entryNames:'[name]-[hash]',chunkNames:'chunk-[hash]',assetNames:'[name]-[hash]',
    loader:{'.png':'file','.webp':'file','.svg':'file','.woff2':'file','.woff':'file','.ttf':'file','.otf':'file'},
    logLevel:'warning',
  };
  const bundled = await build({...options,entryPoints:entries,format:'esm',splitting:true,plugins:[{
    name:'document-entries',setup(plugin) {
      plugin.onResolve({filter:/^page:/},args=>({path:args.path,namespace:'document'}));
      plugin.onLoad({filter:/.*/,namespace:'document'},args=>({...virtual.get(args.path),resolveDir:dir}));
    },
  }]});
  const classicBuild = classics.size ? await build({...options,entryPoints:[...classics],format:'iife'}) : {metafile:{outputs:{}}};
  const outputs = {...bundled.metafile.outputs,...classicBuild.metafile.outputs};
  const outputFor = entry => Object.entries(outputs).find(([,info])=>info.entryPoint === entry)?.[0];
  const url = output => './'+slash(relative(dir,resolve(dir,output)));
  const manifest = {pages:{},outputs:Object.fromEntries(Object.entries(outputs).map(([path,info])=>[
    slash(relative(dir,resolve(dir,path))),{bytes:info.bytes,imports:info.imports.filter(item=>!item.external).map(item=>({path:item.path,kind:item.kind}))},
  ]))};
  for (const page of pages) {
    let html = page.source;
    const css = outputFor('document:page:'+page.name+'.css');
    const js = outputFor('document:page:'+page.name+'.js');
    for (const [index,[tag]] of page.styles.entries()) html = html.replace(tag,index === 0 ? '<link rel="stylesheet" href="'+url(css)+'">' : '');
    for (const [index,[tag]] of page.modules.entries()) html = html.replace(tag,index === page.modules.length-1 ? '<script type="module" src="'+url(js)+'"></script>' : '');
    for (const [tag] of page.classic) {
      const original = attr(tag,'src');
      const output = outputFor(slash(posix.normalize(original)));
      html = html.replace(tag,tag.replace(original,url(output)));
    }
    // Announce all static imports from the HTML to remove serial discovery.
    // Dynamic chunks are excluded so optional screens stay lazy.
    const preloads = new Set();
    function visit(path) {
      for (const item of outputs[path]?.imports || []) {
        if (item.external || item.kind !== 'import-statement' || preloads.has(item.path)) continue;
        preloads.add(item.path);
        visit(item.path);
      }
    }
    if (js) visit(js);
    html = html.replace('</head>',[...preloads].map(path=>'<link rel="modulepreload" href="'+url(path)+'">').join('\n')+'\n</head>');
    await writeFile(join(dir,page.path),html);
    manifest.pages[page.path] = {script:js,style:css,preloads:[...preloads],initialScriptBytes:[js,...preloads].filter(Boolean).reduce((sum,path)=>sum+outputs[path].bytes,0)};
  }
  await writeFile(join(dir,'asset-manifest.json'),JSON.stringify(manifest,null,2)+'\n');
  return manifest;
}
