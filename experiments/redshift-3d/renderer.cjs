// Build the viewer from the same vertex stream, cameras and shaders as the
// playable edition. Keep the inspection hooks out of the racing hot path.
// Each insertion is checked so a changed source layout fails the build.
function instrument(source, fragment) {
  function patch(at, replacement) {
    if (!source.includes(at) || source.indexOf(at) !== source.lastIndexOf(at)) {
      throw new Error('Check Redshift renderer integration at ' + at);
    }
    source = source.replace(at, () => replacement);
  }
  const before = (at, extra) => patch(at, extra + '\n' + at);
  before('uniform vec3 eye;', 'uniform float tilt;\nout vec3 bary;');
  before(
    '  gl_Position=vec4(lens.x*right',
    `
  if(tilt>0.){
    float cs=cos(tilt), sn=sin(tilt);
    float up=height*cs+projected*sn;
    projected=projected*cs-height*sn;
    height=up;
    depth=projected;
  }
  int id=gl_VertexID%3;
  bary=vec3(id==0,id==1,id==2);`,
  );
  before('in vec3 world;', 'in vec3 bary;\nuniform int pass;\nuniform float lift;');
  before('  vec3 rgb=ink;', fragment);
  before('    gl.drawArrays(gl.TRIANGLES', '    submitted+=count/3;');
  patch(
    '  function draw(c, r, reduced) {',
    '  const setView=inspectionCamera(gl,uniform);\n  function draw(c,r,reduced,pass,cam) {',
  );
  before(
    '    gl.clear(gl.COLOR_BUFFER_BIT',
    `
    const blend=setView(pass,cam,relative(yaw,offset,eyeHeight-grade*back,-back),heading,f,cy);`,
  );
  patch('gl.uniform1f(panorama, ease(', 'gl.uniform1f(panorama, (1-blend)*ease(');
  // A traffic shadow is a separate quad. Skip it with its flat sprite card.
  before('      moving.card(pos,', '      if(pass>=2) continue;');
  patch('const roll = -speed', 'const roll = -(1-blend)*speed');
  before(
    '    box(c, p.sky[0], 0, 0, w, h);',
    `
    if(pass!==0){
      drawWorld(c,pass);
      c.restore();
      return;
    }`,
  );
  return source;
}
module.exports = instrument;
