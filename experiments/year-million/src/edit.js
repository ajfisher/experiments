// Timings in seconds. The travelling shots visit samples along the line.
// Only the road and the aerial view measure out the full distances.
const film = {
  width: 1920, height: 816, fps: 24, duration: 180,
  title: 'The Other Hand',
  source: 'Year Million: Science at the Far Edge of Knowledge',
  credit: 'Introduction and editing by Damien Broderick  ·  Atlas & Co., 2008',
  // Start, subject, optional length of the outgoing dissolve.
  shots: [
    [0, 'clasp', .7], [7.5, 'century'], [12, 'family'], [23, 'forty'],
    [31, 'river'], [35, 'history'], [45, 'clay'], [49, 'grain', .45], [53, 'ochre'],
    [57, 'ice'], [62, 'ancestors'], [74.75, 'shell'], [81, 'road'], [88, 'ancestor'],
    [94, 'descent'], [95.5, 'retrace'], [100, 'palm', .6], [105, 'children'],
    [115, 'city'], [119.5, 'orbit', .75], [124, 'return'],
    [130, 'heirs', .9], [147.5, 'strand', .65], [154, 'descendants'],
    [160.25, 'echo', .48], [163.5, 'newborn'], [173, 'credit']
  ],
  cues: [
    [1, 4.15, '', 'Reach left for a parent’s hand.'],
    [4.3, 7.45, '', 'They do the same.'],
    [7.65, 12, 'ONE GENERATION', 'One metre. Twenty-five years.'],
    [16.25, 20.5, '', 'Four metres take you back a century.'],
    [24, 30.75, 'FORTY METRES', 'You could walk a thousand years in half a minute.'],
    [31.2, 35, '1,000 YEARS AGO', 'Would you understand a word they said?'],
    [38.25, 42.25, '', 'Look for your eyes in theirs.'],
    [45, 49, '200 METRES', 'Five thousand years ago, a scribe writes in clay.'],
    [53.15, 56.95, '', 'Before writing, a hand was enough.'],
    [57.1, 62, 'ONE KILOMETRE    ·    25,000 YEARS AGO', 'Thirty-nine kilometres still to walk.'],
    [69, 74, '', 'Who showed her how to thread that shell?'],
    [75.8, 80.2, '', 'And who showed them?', .77, .88],
    [81.4, 87.85, 'FORTY KILOMETRES', 'Forty thousand generations from you to here.'],
    [88.5, 93.65, '', 'A million years ago.'],
    [100.3, 104.8, '', 'Your right hand is still open.', .74, .53],
    [105.8, 109.8, '', 'Suppose someone takes it.'],
    [115.1, 119.4, '', 'How long until their child is born?'],
    [119.55, 124.4, '', 'What if a thousand years passed between generations?'],
    [124.6, 129.8, 'ONE THOUSAND GENERATIONS', 'A million years would fit into a kilometre.'],
    [135, 139.65, '', 'What will they inherit from us?'],
    [148.45, 153.65, '', 'Would they still have hands?'],
    [154.5, 159.7, '', 'A million years from now.'],
    [164.8, 172.35, '', 'Once, the hand that held yours was this small.']
  ]
}

function cutAt(t) {
  const {shots, duration} = film
  const layers = []
  for (let i = 0; i < shots.length; i++) {
    const [start, name, dissolve = 0] = shots[i]
    const end = shots[i + 1]?.[0] ?? duration
    const begin = start - (shots[i - 1]?.[2] || 0) / 2
    if (t >= begin && t < end + dissolve / 2) {
      const u = (t - begin) / (end + dissolve / 2 - begin)
      const fade = dissolve ? Math.max(0, (t - end) / dissolve + .5) : 0
      layers.push({name, u, fade: fade * fade * (3 - 2 * fade)})
    }
  }
  return layers
}

const roadShots = ['forty', 'road', 'descent', 'return']
if (typeof module !== 'undefined') module.exports = {film, cutAt, roadShots}
