// Each photograph contributes the interval between its two outermost
// complete clasps. The last hand of one is the first hand of the next.
// Registration marks measured on 800 × 315 proofs, from the top left.
// [plate, setting, left hand, right hand, eyes of the three people between]
const cast = [
  ['coast',    'floodplain', [150,280],[626,277], [[225,51],[391,52],[545,44]]],
  ['winter',   'ice',        [148,260],[654,268], [[256,92],[406,70],[562,52]]],
  ['harvest',  'floodplain', [166,268],[652,266], [[252,67],[413,84],[568,52]]],
  ['reed',     'floodplain', [153,275],[643,276], [[245,58],[404,96],[557,85]]],
  ['silk',     'river',      [165,263],[641,269], [[241,88],[403,46],[581,76]]],
  ['mill',     'foundry',    [165,262],[665,265], [[242,68],[401,46],[568,71]]],
  ['today',    'horizon',    [152,273],[641,268], [[234,64],[398,58],[557,46]]],
  ['tide',     'city',       [149,280],[647,281], [[239,87],[405,53],[561,98]]],
  ['orbitals', 'orbit',      [160,279],[634,279], [[246,86],[397,48],[559,78]]],
  ['pelagic',  'abyss',      [164,275],[647,276], [[238,57],[400,64],[558,76]]],
  ['kin',      'abyss',      [152,267],[655,266], [[239,58],[407,58],[561,76]]]
]

// Lateral position in people, height above hands and vertical field in
// registration units, then horizontal viewing angle in degrees. Follow a
// gaze, tip down to a hand, then find the next face along the same rail.
const moves = {
  family:    [[0,.51,65,184,-5],[.31,-.03,137,319,-3],[.75,-2.45,195,181,-11],[1,-3.76,135,318,-4]],
  history:   [[0,-4.82,130,313,-9],[.39,-6.28,178,205,-5],[.68,-7.95,179,188,3],[1,-9.64,106,263,0]],
  grain:     [[0,-10.68,46,150,-4],[.55,-11.93,128,308,-3],[1,-13.21,133,316,-10]],
  // Leave the line at the shell pendant. On the return find the clasp
  // between its wearer and her neighbour before rising back to the faces.
  ancestors: [[0,-13.7,133,316,-9],[.33,-15.54,126,304,-5],[.65,-17.52,170,217,4],
              [.85,-17.905,187,175,2],[1,-17.965,148,108,0]],
  retrace:   [[0,-17.5,15,92,0],[.2,-16.68,143,298,5],[.71,-3.21,137,307,8],[1,0,189,180,0]],
  children:  [[0,0,189,180,0],[.38,1.23,137,314,5],[.74,3.07,108,256,8],[1,4.56,140,322,4]],
  heirs:     [[0,4.7,138,314,6],[.22,6.13,118,276,3],[.46,8.33,181,205,-6],
              [.7,10.5,134,319,5],[.82,11.75,131,313,2],[1,12.5,26,117,0]]
}

const generationPlates = [...new Set(cast.flatMap(row => row.slice(0, 2)))]
const presentIndex = cast.findIndex(row => row[0] === 'today')

// Cubic Hermite interpolation with a harmonic-mean tangent. Slow to
// rest at reversals and keep lateral travel monotone between marks.
function carriage(name, u) {
  const path = moves[name]
  let i = 0
  while (i < path.length - 2 && u > path[i + 1][0]) i++
  const a = path[i], b = path[i + 1], span = b[0] - a[0]
  const t = (u - a[0]) / span
  return [1, 2, 3, 4].map(axis => {
    function speed(j) {
      return (path[j + 1][axis] - path[j][axis]) / (path[j + 1][0] - path[j][0])
    }
    function tangent(j) {
      if (j === 0 || j === path.length - 1) {
        if (name === 'retrace' || (name === 'ancestors' && j) || (name === 'children' && !j)) return 0
        return .7 * speed(i)
      }
      const l = speed(j - 1), r = speed(j)
      return l * r <= 0 ? 0 : 2 * l * r / (l + r)
    }
    return a[axis] + (b[axis] - a[axis]) * t * t * (3 - 2 * t)
      + span * t * (1 - t) * ((1 - t) * tangent(i) - t * tangent(i + 1))
  })
}

if (typeof module !== 'undefined') module.exports = { cast, moves, generationPlates, carriage, presentIndex }
