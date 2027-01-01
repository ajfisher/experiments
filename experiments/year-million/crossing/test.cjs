const { test }=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const vm=require('node:vm')
const {film,tracks,crane,shotAt}=require('./edit.js')
const {moves,carriage}=require('../src/line.js')
Object.assign(moves,tracks)

test('metres and changes of scale',()=>{
  for(const [name,track] of Object.entries(tracks)){
    const dir=name==='home'?1:-1
    let x=track[0][1]
    for(let j=1;j<=240;j++){
      const [next,y,field,angle]=carriage(name,j/240)
      assert.ok(dir*(next-x)>0 && Math.abs(angle)<11 && y-field/2>=-40,name+' '+j)
      x=next
    }
  }
  assert.equal(carriage('first',0)[0],-.5)
  assert.equal(carriage('home',1)[0],0)
  assert.deepEqual(crane(1,'forty'),crane(0,'road'))
  const [x,y]=crane(1,'road')
  const span=y*Math.tan(Math.PI/12)*film.width/film.height
  assert.ok(x+span>0 && x-span<-40000)
  assert.ok(Math.abs(x+20000)<1e-6)
})
test('complete forty-five second edit and readable cues',()=>{
  assert.equal(film.duration*film.fps,1080)
  for(let i=0;i<1080;i++){
    const t=i/24, {name,u}=shotAt(t)
    assert.ok(u>=0 && u<1)
    if(name==='road'||name==='forty')assert.ok(crane(u,name).every(Number.isFinite))
    if(Object.hasOwn(tracks,name))assert.ok(carriage(name,u).every(Number.isFinite))
  }
  let end=0
  for(const [a,b,,words] of film.cues){
    assert.ok(a>=end && b<=film.duration && words.split(' ').length<3.4*(b-a))
    end=b
  }
  for(const file of ['camera','edit','cord','flock','weather'])
    new vm.Script(fs.readFileSync('crossing/'+file+'.js','utf8'))
})
if(process.env.VERIFY_MOVIE) test('theatrical export matches the edit',()=>{
  const probe=require('node:child_process').execFileSync('ffprobe',['-v','error','-count_frames',
    '-show_streams','-show_format','-of','json',process.env.VERIFY_MOVIE])
  const {streams,format}=JSON.parse(probe)
  const [v,a]=streams
  assert.equal(v.codec_name,'h264')
  assert.equal(v.width,film.width)
  assert.equal(v.height,film.height)
  assert.equal(v.avg_frame_rate,'24/1')
  assert.equal(Number(v.nb_read_frames),1080)
  assert.equal(a.channels,2)
  assert.equal(a.codec_name,'aac')
  for(const stream of streams) assert.ok(Math.abs(Number(stream.duration)-45)<.025)
  assert.equal(format.tags.title,film.title+(process.env.CLEAN==='yes'?' (No captions)':''))
  assert.match(format.tags.comment,/Year Million.*Damien Broderick.*Atlas & Co., 2008/)
})
