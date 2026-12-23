// All timings are in seconds. Both directions along the road use the same scale
// until we ask what happens if the interval between births changes.
const film = {
  width: 1920, height: 816, fps: 24, duration: 120,
  title: 'The Other Hand',
  source: 'Year Million: Science at the Far Edge of Knowledge',
  credit: 'Introduction and editing by Damien Broderick  ·  Atlas & Co., 2008',
  // Start, subject, optional length of the outgoing dissolve.
  shots: [
    [0, 'clasp', .7], [9, 'century'], [14, 'forty'], [26, 'river'],
    [31.5, 'clay', .42], [36.25, 'ochre'], [41, 'ice'], [46.75, 'road'],
    [54, 'ancestor'], [61, 'palm', .9], [68, 'city'], [73, 'orbit', .75],
    [78, 'return', .95], [84, 'strand', .8], [95, 'descendants'], [102.875, 'echo', .48],
    [106, 'newborn'], [113.25, 'credit']
  ],
  // Visual narration. The first line, when present, is the distance travelled.
  cues: [
    [1.1, 4.7, '', 'Reach left for a parent’s hand.'],
    [4.85, 8.65, '', 'They do the same.'],
    [9.15, 14, 'ONE GENERATION', 'One metre. Twenty-five years.'],
    [14.55, 18.6, '', 'Four metres take you back a century.'],
    [20, 25.8, 'FORTY METRES', 'You could walk a thousand years in half a minute.'],
    [26.25, 31.2, '1,000 YEARS AGO', 'Would you understand a word they said?'],
    [31.75, 36, '200 METRES', 'Five thousand years ago, a scribe writes in clay.'],
    [36.5, 40.8, '', 'Before writing, a hand was enough.'],
    [41.2, 46.65, 'ONE KILOMETRE    ·    25,000 YEARS AGO', 'Thirty-nine kilometres still to walk.'],
    [47.6, 53.9, 'FORTY KILOMETRES', 'Forty thousand generations to your left.'],
    [54.7, 60.5, '', 'A million years ago.'],
    [61.65, 67.55, '', 'Your right hand is still open.', .74, .53],
    [68.25, 72.9, '', 'Suppose someone takes it.'],
    [73.15, 78.85, '', 'What if a thousand years passed between generations?'],
    [79.2, 84.3, 'ONE THOUSAND GENERATIONS', 'A million years would fit into a kilometre.'],
    [88.25, 93.45, '', 'Would they still have hands?'],
    [95.5, 100.5, '', 'A million years from now.'],
    [106.8, 112.75, '', 'Once, the hand that held yours was this small.']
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

if (typeof module !== 'undefined') module.exports = {film, cutAt}
