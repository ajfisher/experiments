// A hand-cut, stepped italic bitmap logotype, drawn once at the title.
(() => {
 const alphabet={
 O:['01111110','11111111','11100111','11100111','11100111','11100111','11100111','11100111','11100111','11111111','01111110'],
 V:['11100111','11100111','11100111','11100111','11100111','11100111','11100111','11100111','01111110','00111100','00111100'],
 E:['1111111','1111111','1110000','1110000','1111110','1111110','1110000','1110000','1110000','1111111','1111111'],
 R:['11111110','11111111','11100111','11100111','11100111','11111110','11111100','11101110','11100111','11100111','11100111'],
 C:['01111110','11111111','11100111','11100000','11100000','11100000','11100000','11100000','11100111','11111111','01111110'],
 L:['1110000','1110000','1110000','1110000','1110000','1110000','1110000','1110000','1110000','1111111','1111111'],
 K:['11100111','11100111','11101110','11101110','11111100','11111000','11111100','11101110','11101110','11100111','11100111']
 }
 const sign=document.getElementById('word')
 const c=sign.getContext('2d')
 const points=new Set()
 let cursor=0
 for(let ch of 'OVERCLOCK'){
   const letter=alphabet[ch]
   for(let y=0;y<44;y++){
     const line=letter[y>>2]
     for(let x=0;x<line.length*3;x++){
       if(line[Math.floor(x/3)]==='1')points.add(y*512+cursor+x+Math.floor((45-y)/4))
     }
   }
   cursor+=letter[0].length*3+3
 }
 const w=cursor+18
 sign.width=w*4;sign.height=240
 c.scale(4,4);c.translate(5,3)
 function stamp(x,y,ink){
   c.fillStyle=ink
   for(const p of points)c.fillRect((p%512)+x,Math.floor(p/512)+y,1,1)
 }
 for(let y=-2;y<=12;y+=2){
   for(let x=-2;x<=2;x+=2)stamp(x-Math.floor(Math.max(y,0)/4),y,'#160e2d')
 }
 for(let i=10;i>0;i--){
   stamp(-Math.floor(i/4),i,i>8?'#721047':i>5?'#cd1455':i>2?'#ff3979':'#ff7547')
 }
 // Palette changes by scanline, with a second highlight on the bevels.
 for(const p of points){
   const x=p%512,y=Math.floor(p/512)
   const edge=!points.has(p-512)||!points.has(p-1)
   const shadow=!points.has(p+512)||!points.has(p+1)
   c.fillStyle=edge?'#fffdf1':shadow?'#ff987e':y<14?'#fff7df':y<22?'#ffefdc':y===22?'#ffffff':y<27?'#ffdcc9':y<33?'#ffc6af':y<40?'#ffb99f':'#ffa685'
   c.fillRect(x,y,1,1)
 }
 let seed=1529
 function rand(){seed=seed*16807%2147483647;return seed/2147483647}
 const stars=document.getElementById('twinkles')
 for(let i=0;i<53;i++){
   const star=document.createElement('i')
   const x=rand(),y=rand()*(x<.5?.54:.19)
   star.style.cssText='left:'+100*x+'%;top:'+100*y+'%;--z:'+(i%7===0?13:5)+'px;animation-delay:-'+rand()*6+'s;animation-duration:'+(2.7+rand()*4)+'s'
   stars.append(star)
 }
})()
