(() => {
  'use strict';
  window.WrongwaveStations = [
    {
      id: 'tram', frequency: 883, name: 'The Last Tram', location: 'Fitzroy North',
      description: 'A night service for the things you left behind.', pad: 'Ring bell',
      colour: '#ff793f', fragment: 'The first two digits are ten.', digits: '10',
      alt: 'A green and cream Melbourne tram floats above corrugated rooftops under an enormous orange eclipse.'
    },
    {
      id: 'tide', frequency: 947, name: 'Low Tide Service', location: 'Flinders Street, lower concourse',
      description: 'Tide tables from beneath the Flinders Street clocks.', pad: 'Send sonar',
      colour: '#67d7c3', fragment: 'The next digit is zero.', digits: '0',
      alt: 'A whale swims over the green dome of Flinders Street Station. Amber station lamps glow through the turquoise water.'
    },
    {
      id: 'ibis', frequency: 1031, name: 'Ibis Exchange', location: 'Sydney Road, Brunswick',
      description: 'Your call is important to the birds.', pad: 'Page a bird',
      colour: '#c4a0fc', fragment: 'After the decimal, dial nine.', digits: '.9',
      alt: 'A white ibis holds a cable in its beak above a vintage telephone switchboard. Its colleagues work the next row.'
    },
    {
      id: 'return', frequency: 1009, name: 'The Return Line', location: 'Yarra River, midstream',
      description: 'One phone is still ringing on the other side.', pad: 'Answer call',
      postcardNote: 'We followed your signal to the river steps. The driver held the tram for us. The whale got a window seat.',
      colour: '#78cbe7', alt: 'An orange payphone stands in the middle of the Yarra. A blue aurora glows inside the booth.'
    }
  ];
  // CloudFront keeps /wrongwave in the address bar even when it serves index.html.
  const scriptURL = document.currentScript.src || document.baseURI;
  window.wrongwaveAsset = path => window.WrongwaveAssets?.[path] || new URL(path,scriptURL).href;
})();
