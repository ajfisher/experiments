const fs=require('node:fs');
const {execFileSync}=require('node:child_process');
const output = process.env.EXPERIMENT_OUTPUT || 'dist';
const read=f=>fs.readFileSync('src/'+f,'utf8');
const webp=execFileSync('cwebp',['-quiet','-q','91','-alpha_q','100','-resize','900','900','src/multipail.png','-o','-']);
const page=read('index.html')
 .replace('src="multipail.png"',()=> 'src="data:image/webp;base64,'+webp.toString('base64')+'"')
 .replace('<link rel="stylesheet" href="style.css">',()=>'<style>'+read('style.css')+'</style>')
 .replace(/<script src="(\w+\.js)"><\/script>/g,(_,f)=>'<script>'+read(f)+'</script>');
fs.mkdirSync(output,{recursive:true});
fs.writeFileSync(output + '/index.html',page);
fs.copyFileSync('src/results.png',output + '/results.png');
console.log('Packed',webp.length,'image bytes into',Buffer.byteLength(page),'bytes of HTML');
