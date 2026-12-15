const paths = {
  play: 'M6 4v16l14-8z',
  stop: 'M5 5h14v14H5z',
  folder: 'M3 19V5h7l2 3h9v11z',
  help: 'M8 8a4 4 0 1 1 6 3.5q-2 1-2 3M12 19v.2',
  mix: 'M3 7h9m4 0h5M3 17h5m4 0h9M12 4v6m0-6h4v6h-4M8 14v6m0-6h4v6H8',
  disc: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0M5.5 12a6.5 6.5 0 0 1 5-6.4',
  shuffle: 'M3 6h2c6 0 8 12 13 12h3m-3-3 3 3-3 3M3 18h2q2 0 4-3m6-7q1-2 3-2h3m-3-3 3 3-3 3',
  undo: 'M9 5 3 11l6 6M4 11h10q7 0 7 8',
  keys: 'M2 5h20v14H2zM8 5v14m8-14v14M7 5v7h2V5m6 0v7h2V5',
  stack: 'm2 7 10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',
  dice: 'M3 3h18v18H3zM7 7v.5m10-.5v.5m-5 4.5v.5M7 17v.5m10-.5v.5',
  download: 'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5',
  duplicate: 'M8 8h13v13H8zM4 16H3V3h13v1',
  remove: 'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
  preview: 'M3 9h4l6-5v16l-6-5H3zM16 8q4 4 0 8m3-11q6 7 0 14',
  close: 'M5 5l14 14M5 19 19 5',
  add: 'M12 4v16M4 12h16',
  kick: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0M5 18l-2 3m16-3 2 3',
  snare: 'M3 10h18v8q-9 4-18 0zM3 13l4 5 5-5 5 5 4-5M4 3l9 5m7-5-5 4',
  closedhat: 'M3 10h18M3 14h18M12 4v16M6 9l6-2 6 2',
  wood: 'm2 12 13-6 7 4-13 7zM2 12v4l7 5 13-7v-4M9 17v4M3 3l7 6',
  bass: 'M2 12c4-13 6-13 10 0s6 13 10 0',
  pluck: 'M2 12h3l2-8 4 16 3-13 3 9 2-4h3',
  bell: 'M3 17h18q-3-3-3-7a6 6 0 0 0-12 0q0 4-3 7m7 3q2 2 4 0',
};
function icon(name) {
  const shape = paths[name] || paths.pluck;
  const fill = ['play', 'stop'].includes(name) ? 'currentColor' : 'none';
  return `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true" stroke="currentColor" fill="${fill}" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round"><path d="${shape}"/></svg>`;
}
if (typeof module !== 'undefined') module.exports = icon;
