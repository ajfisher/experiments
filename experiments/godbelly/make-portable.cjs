/* Package the buildless site as one double-clickable, fully offline arcade. */
'use strict';
const fs=require('node:fs');
const path=require('node:path');
const source=path.join(__dirname,'src');
const read=name=>fs.readFileSync(path.join(source,name),'utf8');
const mime={'.ttf':'font/ttf','.webp':'image/webp'};
function asset(name){
  const type=mime[path.extname(name)];
  if(!type)throw new Error('Unknown bundled asset '+name);
  const data=fs.readFileSync(path.join(source,name)).toString('base64');
  return 'data:'+type+';base64,'+data;
}
let html=read('index.html');
const css=read('style.css').replace(/url\((assets\/[^)]+)\)/g,(_,name)=>'url('+asset(name)+')');
html=html.replace('<link rel="stylesheet" href="style.css">',()=>'<style>\n'+css+'\n</style>');
html=html.replace(/\s*<link rel="preload"[^>]+>/g,'');
html=html.replace(/src="(assets\/[^"]+)"/g,(_,name)=>'src="'+asset(name)+'"');
const scripts=[];
html=html.replace(/\s*<script defer src="([^"]+)"><\/script>/g,(_,name)=>{
  scripts.push(read(name));return '';
});
const licenses=['assets/barlow-license.txt','assets/space-mono-license.txt'].map(read).join('\n\n');
html=html.replace('</body>',()=>'<script type="text/plain" id="font-licenses">'+licenses+'</script>\n<script>\n'+scripts.join('\n')+'\n</script>\n</body>');
const output=path.resolve(__dirname,'../../exports/GODBELLY.html');
fs.mkdirSync(path.dirname(output),{recursive:true});
fs.writeFileSync(output,html);
console.log('Packed '+path.basename(output)+' ('+Math.round(Buffer.byteLength(html)/1024)+' KiB).');
