const stations = ['tram', 'tide', 'ibis', 'return'];
const files = [
  'receiver.css', 'tape-worklet.js', 'assets/wrongwave-fm.jpg',
  'assets/fonts/barlow-condensed-800-italic.woff2', 'assets/fonts/plex-mono-500.woff2',
  'assets/fonts/LICENSE-Barlow.txt', 'assets/fonts/LICENSE-Plex.txt',
  ...stations.flatMap(id => ['assets/art/' + id + '.webp', 'assets/voice/' + id + '.mp3'])
];
module.exports = files;
