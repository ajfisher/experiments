// Choose the scene budget before constructing meshes or allocating GPU resources.
// The renderer adapts resolution within the selected pixel budget.
const profiles = {
  low: {
    pixels: 960 * 540,
    samples: 0,
    shadows: [768, 768],
    effects: false,
    surfaceStep: 4,
    localRoads: 2000,
    localBuildings: 2300,
    parapets: 0,
    treeStep: 4,
    treeRange: 2200,
    treeDetail: 70,
    traffic: 0.25,
  },
  laptop: {
    pixels: 1920 * 1080,
    samples: 2,
    shadows: [1024, 1536, 1536, 2048],
    effects: true,
    surfaceStep: 2,
    localRoads: Infinity,
    localBuildings: 4500,
    parapets: 2200,
    treeStep: 2,
    treeRange: 4200,
    treeDetail: 120,
    traffic: 0.6,
  },
  high: {
    pixels: 3840 * 2160,
    samples: 4,
    shadows: [2048, 3072, 3072, 4096],
    effects: true,
    surfaceStep: 1,
    localRoads: Infinity,
    localBuildings: Infinity,
    parapets: Infinity,
    treeStep: 1,
    treeRange: 6500,
    treeDetail: 190,
    traffic: 1,
  },
};

const requested = new URLSearchParams(globalThis.location?.search).get('quality');
export const profile = Object.hasOwn(profiles, requested) ? requested : 'laptop';
export const graphics = profiles[profile];

// Build the city a few blocks at a time. Allow paints, worker messages and
// garbage collection between batches, even when the inputs are already cached.
export async function* sceneCells(cells) {
  let start = performance.now();
  let count = 0;
  for (const cell of cells) {
    yield cell;
    if (++count < 12 && performance.now() - start < 6) continue;
    await new Promise((resume) => {
      const fallback = setTimeout(resume, 80);
      requestAnimationFrame(() => {
        clearTimeout(fallback);
        resume();
      });
    });
    start = performance.now();
    count = 0;
  }
}
