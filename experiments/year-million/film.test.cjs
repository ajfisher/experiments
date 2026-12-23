const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { film, cutAt } = require('./src/edit.js')

test('every frame has an exposure, including both sides of each dissolve', () => {
  for(let i=0; i<film.duration*film.fps; i++){
    const t=i/film.fps
    const layers=cutAt(t)
    assert.ok(layers.length===1 || layers.length===2)
    for(const {u,fade} of layers) {
      assert.ok(u>=0 && u<=1)
      assert.ok(fade>=0 && fade<=1)
    }
    if(layers.length===1) assert.equal(layers[0].fade,0)
  }
  for(const [i,[,,duration]] of film.shots.entries()){
    if(duration) assert.equal(cutAt(film.shots[i+1][0])[0].fade,.5)
  }
})

test('all source plates, sound and scripts are present on a fresh checkout', () => {
  for(const file of ['edit','portraits','camera','people','road','strand']){
    new (require('node:vm').Script)(fs.readFileSync('src/'+file+'.js','utf8'))
  }
  const names = film.shots.map(s=>s[1]).filter(s=>!['forty','road','strand','return','echo','credit'].includes(s))
  for(const name of [...names,'steppe','horizon','ranges']) {
    const file=fs.readFileSync('assets/'+name+'.webp')
    assert.equal(file.toString('ascii',8,12),'WEBP')
  }
  for(const [key,length] of [['score',120],['air',80]]){
    const {execFileSync}=require('node:child_process')
    const seconds=Number(execFileSync('ffprobe',['-v','error','-show_entries','format=duration',
      '-of','default=nw=1:nk=1','assets/'+key+'.mp3']))
    assert.ok(Math.abs(seconds-length)<.1)
  }
})

test('visual script and source attribution',()=>{
  let last=0
  const transcript=fs.readFileSync('src/transcript.txt','utf8').replace(/\s+/g,' ')
  for(const [start,end,label,copy] of film.cues){
    assert.ok(start>=last && end<=film.duration)
    assert.ok((label+' '+copy).trim().split(/\s+/).length < (end-start)*3.5,copy)
    for(const line of [label,copy]) assert.ok(transcript.includes(line.replace(/\s+/g,' ')), line)
    last=end
  }
  assert.ok(transcript.includes(film.source))
  assert.match(film.source,/Year Million/)
  assert.match(film.credit,/Damien Broderick.*Atlas & Co., 2008/)
})
