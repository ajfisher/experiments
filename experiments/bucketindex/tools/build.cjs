const hosted=process.env.EXPERIMENT_OUTPUT || 'aws-dist';
const fs=require('node:fs'),{execFileSync}=require('node:child_process'),crypto=require('node:crypto');
const input='../../.local/bucketindex-original.mp4';
if(!fs.existsSync(input))throw Error('See README.md for the local Bucket Index video');
fs.mkdirSync('checks',{recursive:true});
if(crypto.createHash('sha256').update(fs.readFileSync(input)).digest('hex')!=='2b0da63af1dfb0a33cd5ef9cd07d17eac8b50ba0f212bc969c607064df4f6a08')throw Error('Unexpected clip, check timestamps');
fs.mkdirSync('dist',{recursive:true});
const video=(...args)=>execFileSync('ffmpeg',['-v','error','-nostdin','-y','-threads','1',...args]);
video('-i',input,'-map','0:v','-map','0:a','-c','copy','-movflags','+faststart','dist/demo.mp4');
console.log('Packaged original video and audio');
video('-ss','1.53','-i',input,'-frames:v','1','-threads','1','-q:v','3','checks/still.jpg');
execFileSync('cwebp',['-quiet','-q','90','-resize','660','660','src/multipail.png','-o','checks/multipail.webp']);
const read=f=>fs.readFileSync('src/'+f,'utf8');
const asset=(name,type)=>'data:'+type+';base64,'+fs.readFileSync(name).toString('base64');
function packagePage(aws){
const css=read('style.css').replace(/url\(([^)]+\.woff2)\)/g,(_,name)=>{
  if(!aws)return 'url('+asset('src/'+name,'font/woff2')+')';
  fs.copyFileSync('src/'+name,hosted+'/'+name);
  return 'url(/bucketindex/'+name+')';
});
const html=read('index.html').replace('<link rel="stylesheet" href="style.css">',()=>'<style>'+css+'</style>')
 .replace(/<script src="(\w+\.js)"><\/script>/g,(_,name)=>'<script>'+read(name)+'</script>')
 .replace('poster="still.jpg"','poster="'+asset('checks/still.jpg','image/jpeg')+'"')
 .replace('src="multipail.webp"','src="'+asset('checks/multipail.webp','image/webp')+'"')
 .replace('</head>',()=>'<link rel="license" href="data:text/plain;base64,'+Buffer.from(read('LICENSE-Plex.txt')+'\n'+read('schibsted-grotesk-OFL.txt')).toString('base64')+'"></head>');
if(!aws)return html;
if(!html.includes('<html lang="en-AU">'))throw Error('Missing study page marker');
return html.replace('<html lang="en-AU">','<html lang="en-AU" data-collect="yes" data-host="aws">');
}
fs.writeFileSync('dist/index.html',packagePage(false));
fs.mkdirSync(hosted,{recursive:true});
fs.copyFileSync('dist/demo.mp4',hosted+'/demo.mp4');
for(const dir of ['dist',hosted]) fs.copyFileSync('src/preview.png',dir+'/preview.png');
// This site is also built manually outside the collection release.
fs.writeFileSync(hosted+'/index.html',execFileSync('python3',['../../tools/site_analytics.py'],{
  input:packagePage(true),maxBuffer:8*1024*1024
}));
console.log('Packed personal and CloudFront study pages');
