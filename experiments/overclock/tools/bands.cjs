// Cache the envelope of the actual stereo print. Both players can then seek
// to the same frame, even with the sound switched off.
const fs=require('node:fs')
const assert=require('node:assert/strict')
const wav=fs.readFileSync(process.argv[2])
const rate=wav.readUInt32LE(24), length=wav.readUInt32LE(40)/4
assert.equal(rate,48000);assert.equal(length,68*90000)
const count=length/800, data=Buffer.alloc(count*3),env=[0,0,0]
let lo=0,sub=0,lp=0
for(let f=0;f<count;f++){
 let bass=0,body=0,air=0
 for(let i=0;i<800;i++){
  const base=44+(800*f+i)*4
  const x=(wav.readInt16LE(base)+wav.readInt16LE(base+2))/65536
  lo+=.016*(x-lo);sub+=.016*(lo-sub)
  lp+=.32*(x-lp)
  bass+=sub*sub;body+=x*x;air+=(x-lp)*(x-lp)
 }
 const powers=[bass,body,air]
 for(let i=0;i<3;i++){
   const v=Math.min(1,Math.sqrt(powers[i]/800)*[4.95,3.25,15.4][i])
   env[i]=Math.max(v,env[i]*[.82,.76,.70][i])
   data[3*f+i]=Math.round(env[i]*255)
 }
}
fs.writeFileSync(process.argv[3],'// Generated with tools/bands.cjs from the stereo master.\nconst bands=atob("'+data.toString('base64')+'");\n')
console.log('Analysed',count,'stereo frames for low, broadband and high frequency energy')
