const fs=require('fs');process.chdir(__dirname+'/..');
const read=f=>fs.readFileSync(f,'utf8');
const parts=['common','layout','design','drawing','process','motion','fast-frame','blueprint','diagnostics','catalog','guidance','visibility','workspace','metrics','main'];
const code='(function(KB){\n"use strict";\n'+parts.map(k=>read(k+'.js')).join('\n')+'\n})(window.KB);';
new Function(code);
fs.writeFileSync('workbench.js',code);
for (const [, path] of read('index.html').matchAll(/<script\s+src="([^"]+)"><\/script>/g)) {
    new Function(read(path));
}
let html=read('index.html').replace(/<link\s+rel="stylesheet"\s+href="([^"]+)">/g,(_,p)=>'<style>\n'+read(p)+'\n</style>').replace(/<script\s+src="([^"]+)"><\/script>/g,(_,p)=>'<script>\n'+read(p).replaceAll('</script>','<\\/script>')+'\n</script>');
fs.writeFileSync('K-Bend-Studio-Next.html',html);
console.log('K-Bend Studio',html.length);
