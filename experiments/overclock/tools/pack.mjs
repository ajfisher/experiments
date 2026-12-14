// The player needs no server or network, including in its one-file edition.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('..',import.meta.url)))
const read=f=>readFileSync(f,'utf8')
const embed=f=>'data:'+({png:'image/png',woff2:'font/woff2',mp3:'audio/mpeg'}[f.split('.').at(-1)])+';base64,'+readFileSync(f).toString('base64')
let html=read('index.html')
 .replace('<link rel="stylesheet" href="style.css">',()=>'<style>'+read('style.css').replace(/url\((assets\/[^)]+)\)/g,(_,f)=>'url('+embed(f)+')')+'</style>')
 .replace('src="assets/overclock.mp3"',()=> 'src="'+embed('assets/overclock.mp3')+'"')
 .replace(/<script src="(src\/[^"]+)"><\/script>/g,(_,f)=>'<script>\n'+read(f)+'\n</script>')
 .replace('</head>',()=>'<\x21-- Font licences\n'+['schibsted-grotesk-OFL.txt','LICENSE-Plex.txt'].map(f=>read('assets/'+f)).join('\n').replaceAll('--','—')+'-->\n</head>')
if(/(?:src="(?:src|assets)\/|url\(assets\/)/.test(html))throw Error('Unpacked dependency')
const destination=process.argv[2]||'../../exports/Overclock.html'
if(!process.argv[2])mkdirSync('../../exports',{recursive:true})
writeFileSync(destination,html)
console.log('Wrote',destination,Buffer.byteLength(html),'bytes')
