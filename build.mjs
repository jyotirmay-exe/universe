import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {Script} from 'node:vm';
const base=new URL('./',import.meta.url);
let html=await readFile(new URL('index.html',base),'utf8');
for(const match of [...html.matchAll(/<script defer src="([\w.-]+)"><\/script>/g)]){
  const code=await readFile(new URL(match[1],base),'utf8');
  new Script(code,{filename:match[1]});
  html=html.replace(match[0],()=>`<script>\n${code.replace(/<\/script/gi,'<\\/script')}\n</script>`);
}
for(const match of [...html.matchAll(/<link rel="stylesheet" href="([\w.-]+)">/g)]){
  const css=await readFile(new URL(match[1],base),'utf8');
  html=html.replace(match[0],()=>`<style>\n${css}\n</style>`);
}
await mkdir(new URL('dist/',base),{recursive:true});
await writeFile(new URL('dist/index.html',base),html);
console.log(`Built offline workbench: dist/index.html (${Buffer.byteLength(html)} bytes)`);
