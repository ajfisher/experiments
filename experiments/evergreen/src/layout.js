// Shared by the room modeller and the light baker. Wall-local metres, left
// to right as seen from inside. Wall zero is the wall with the fireplace.
function furnish(room, i, { windowBay, fireplace, sofa, table, bookcase, sconce, television, picture }) {
  if (i === 0) {
    windowBay(-2.261, 3.817);
    fireplace(2.422);
    sofa(-2.291, 2.688, room ? '#935a4f' : '#ad704b');
    table(-4.93);
    bookcase(4.669, 1.445);
  } else if (i === 2) {
    windowBay(1.72, 4.1);
    sofa(1.71, 2.937, room ? '#c49b66' : '#77332a');
    table(-1.09);
    bookcase(-3.241, 2.835);
    sconce(4.871, 2.176);
  } else {
    const s = i === 1 ? 1 : -1;
    if (i === 3) {
      television(2.421);
      picture(2.422, 2.637, 1.694, 1.186);
      sconce(4.519, 2.227);
    } else {
      windowBay(-2.41, 3.48);
      sofa(-2.391, 1.878, '#aa855f');
    }
    picture(s * 2.481, 2.443, 1.931, 1.507);
    sofa(s * 2.443, 2.639, room ? '#806349' : '#2f5548');
    table(s * 0.465);
    sconce(s * 4.228, 2.23);
    if (i === 3) sconce(0.649, 2.23);
  }
}
if (typeof module !== 'undefined') module.exports = furnish;
