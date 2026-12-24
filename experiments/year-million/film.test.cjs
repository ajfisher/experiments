const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { film, cutAt, roadShots } = require('./src/edit.js')
const { cast, moves, generationPlates, carriage, presentIndex } = require('./src/line.js')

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

test('travelling camera follows the chain into the past, back to today and into the future', () => {
  const left = ['family', 'history', 'grain', 'ancestors']
  const right = ['retrace', 'children', 'heirs']
  const shots = film.shots.map(([, name]) => name).filter(name => Object.hasOwn(moves, name))
  assert.deepEqual(shots, [...left, ...right])

  // Even when a cutaway interrupts travel, the next shot must resume further along.
  let previous
  for (const name of shots) {
    const path = moves[name]
    const direction = left.includes(name) ? -1 : 1
    assert.equal(path[0][0], 0)
    assert.equal(path.at(-1)[0], 1)
    for (const [u, ...mark] of path) {
      const pose = carriage(name, u)
      mark.forEach((value, axis) => assert.ok(Math.abs(pose[axis] - value) < 1e-8, name))
    }
    const start = carriage(name, 0)[0]
    if (previous !== undefined) assert.ok(direction * (start - previous) >= 0, name)
    previous = start
    for (let i = 1; i <= 240; i++) {
      const [x, height, field, yaw] = carriage(name, i / 240)
      assert.ok([x, height, field, yaw].every(Number.isFinite) && field > 0, name)
      assert.ok(direction * (x - previous) > 0, name + ' reversed or stopped')
      previous = x
    }
  }

  const centre = plate => 3 * (cast.findIndex(([name]) => name === plate) - presentIndex)
  assert.equal(cast[0][0], 'coast')
  assert.ok(Math.abs(carriage('ancestors', 1)[0] - centre('coast')) < .1)
  assert.equal(carriage('retrace', 0)[0], centre('coast') + .5)
  const sequence = film.shots.map(([, name]) => name)
  assert.deepEqual(sequence.slice(sequence.indexOf('ancestors'), sequence.indexOf('retrace') + 1),
    ['ancestors', 'shell', 'road', 'ancestor', 'descent', 'retrace'])
  assert.equal(carriage('retrace', 1)[0], centre('today'))
  assert.deepEqual(carriage('retrace', 1), carriage('children', 0))
  assert.ok(Math.abs(carriage('heirs', 1)[0] - centre('kin')) < 1.5)
})

test('each 800 × 315 registration proof has three faces between its two clasps', () => {
  for (const [name, , [left, ly], [right, ry], eyes] of cast) {
    assert.ok(0 < left && left < right && right < 800, name)
    assert.ok([ly, ry].every(y => y > 235 && y < 315), name)
    assert.ok(Math.abs(ly - ry) < 15, name)
    assert.equal(eyes.length, 3, name)
    const spacing = (right - left) / 3
    eyes.forEach(([x, y], i) => {
      assert.ok(x > left + i * spacing && x < left + (i + 1) * spacing, name)
      assert.ok(y > 0 && y < Math.min(ly, ry), name)
    })
  }
})

test('all source plates, sound and scripts are present on a fresh checkout', () => {
  for(const file of ['edit','line','travelling','portraits','camera','people','road','strand']){
    new (require('node:vm').Script)(fs.readFileSync('src/'+file+'.js','utf8'))
  }
  const scenes = new Set([...Object.keys(moves), ...roadShots, 'strand', 'echo', 'credit'])
  const names = film.shots.map(([, name]) => name).filter(name => !scenes.has(name))
  for(const name of new Set([...names, ...generationPlates, 'steppe', 'horizon', 'ranges'])) {
    const file=fs.readFileSync('assets/'+name+'.webp')
    assert.equal(file.toString('ascii',8,12),'WEBP')
  }
  for(const [key,length] of [['passage',180],['air',80]]){
    const {execFileSync}=require('node:child_process')
    const seconds=Number(execFileSync('ffprobe',['-v','error','-show_entries','format=duration',
      '-of','default=nw=1:nk=1','assets/'+key+'.mp3']))
    assert.ok(Math.abs(seconds-length)<.1, key + ' lasts ' + seconds + ' seconds')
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
