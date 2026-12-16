// Native WebGL 2. World positions are local metres, Y up, +Z north.
// Use the depth buffer for the stacked junctions and a small drawing buffer
// for a common pixel grid with the hand-painted cars and title.
const roadVertex = `#version 300 es
layout(location=0) in vec3 position;
layout(location=1) in vec3 colour;
layout(location=2) in float surface;
layout(location=3) in vec2 uv;
uniform vec3 eye;
uniform vec2 forward;
uniform vec3 lens;
uniform float panorama;
out vec3 world;
out vec3 ink;
out vec2 tex;
out float depth;
flat out int material;
void main(){
  vec3 delta=position-eye;
  depth=dot(delta.xz,forward);
  float right=dot(delta.xz,vec2(forward.y,-forward.x));
  // A panoramic lens brings the distant city into peripheral view on the
  // bridge. Keep nearby scenery, carriageways and traffic in perspective.
  float projected=depth;
  float height=delta.y;
  if(panorama>0.){
    float r=length(delta.xz);
    float k=panorama*smoothstep(140.,680.,r)*smoothstep(-.62,-.19,depth/max(1.,r));
    projected+=k*r*max(1.1,lens.x*1.19);
    height*=1.+k*1.26;
    depth=mix(depth,r,k);
  }
  // Off-axis projection allows the horizon to follow the road grade.
  gl_Position=vec4(lens.x*right,lens.y*height+lens.z*projected,1.0001*projected-.8,projected);
  ink=colour;
  world=position;
  material=int(surface);
  tex=uv;
}`;

const roadFragment = `#version 300 es
precision highp float;
in vec3 world;
in vec3 ink;
in vec2 tex;
in float depth;
flat in int material;
uniform sampler2D atlas;
uniform vec3 haze,paint,lamps,glass;
uniform float dark;
uniform vec2 driver;
out vec4 pixel;
float noise(vec2 x) {
  vec3 v=fract(x.xyx*vec3(.1031,.103,.0973));
  v+=dot(v,v.yzx+33.33);
  return fract((v.x+v.y)*v.z);
}
void main(){
  vec3 rgb=ink;
  float opacity=1.;
  if(material==1){
    vec4 sampleColour=texture(atlas,tex);
    if(sampleColour.a<.045) discard;
    opacity=sampleColour.a;
    rgb=sampleColour.rgb;
  } else if(material==2){
    // Break up the glass into banks of lit offices on all four faces.
    vec2 pane=vec2((world.x+world.z)*.34,world.y*.29);
    float n=noise(floor(pane));
    vec2 edge=fract(pane);
    if(edge.x<.18 || edge.y<.34) rgb*=.74;
    else rgb=mix(rgb,n>.87?lamps:glass,n>.87?.84:.13+.38*n);
  } else if(material>=11 || material==4){
    float side=abs(tex.x), along=tex.y;
    float coarse=noise(floor(tex*vec2(9.,1.6)));
    float stripeBand=step(7.,mod(along,14.));
    rgb+=.014*stripeBand+.027*(coarse-.5);
    if(material>=11){
      // Paint follows the active lane count. Evaluate it on the
      // continuous surface so the dashes stay put around a changing radius.
      float edge=float(material-10)*1.925;
      float lineDist=abs(mod(tex.x+edge+1.925,3.85)-1.925);
      float aa=min(.2,fwidth(side)*.6);
      float stripe=1.-smoothstep(.064,.086+aa,lineDist);
      if(side<edge-.3 && mod(along,12.)<4.) rgb=mix(rgb,paint,stripe);
      if(abs(side-edge-.06)<.09+aa*.45) rgb=paint;
      if(side>edge+.38) rgb=mod(along,8.)<4.?vec3(.94,.22,.37):paint*.88;
      if(abs(side-edge+.22)<.065 && mod(along,12.)<.32) rgb=lamps;
      vec2 ahead=vec2(tex.x-driver.x,along-driver.y);
      if(ahead.y>0. && dark>0.){
        float spread=1.+ahead.y*.118;
        float beam=1.-smoothstep(0.,spread,abs(abs(ahead.x)-.77));
        rgb+=vec3(.18,.18,.15)*dark*beam*(1.-smoothstep(12.,68.,ahead.y));
      }
      // Passing pools of light under the paired street lamps.
      rgb+=lamps*.07*dark*smoothstep(0.,1.,cos(along*.157))*side/6.;
    } else if(mod(side+1.925,3.85)<.15 && mod(along,12.)<4.) rgb=paint*.78;
  } else if(material==5){
    vec2 tile=floor(world.xz*vec2(.08,.4));
    float flicker=noise(tile);
    rgb+=mix(vec3(.04,.08,.13),lamps*.55,step(.94,flicker))*flicker;
  } else if(material==6){
    if(mod(tex.y,11.)<.42) rgb=lamps;
    else if(tex.x>.78) rgb=glass;
    else if(tex.x<.32) rgb*=.58;
  }
  float fog=1.-exp(-max(0.,depth-72.)*.00033);
  rgb=mix(rgb,haze,fog);
  // Ordered half-step dithering and a 5-bit colour ramp like a 16-bit frame buffer.
  vec2 parity=mod(floor(gl_FragCoord.xy),2.);
  float phase=parity.x==parity.y?parity.x:2.+parity.x;
  rgb=floor(rgb*31.+.125+phase*.25)/31.;
  pixel=vec4(rgb,opacity);
}`;

function gpuProgram(gl) {
  const program = gl.createProgram();
  for (const [stage, source] of [
    [gl.VERTEX_SHADER, roadVertex],
    [gl.FRAGMENT_SHADER, roadFragment],
  ]) {
    const shader = gl.createShader(stage);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  return program;
}

function rgbFloats(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

// Pack the generated sprites once per lighting change. Only their geometry
// moves. Nearest filtering preserves the authored pixel steps.
function spriteSheet(gl, sprites) {
  const size = 2048,
    coords = new Map();
  const sheet = bitmap(size, size, (c) => {
    let x = 0,
      y = 0,
      row = 0;
    for (const image of Object.values(sprites).sort((a, b) => b.height - a.height)) {
      if (x + image.width > size) {
        x = 0;
        y += row + 2;
        row = 0;
      }
      if (y + image.height > size) throw Error('Sprite atlas full');
      c.drawImage(image, x, y);
      coords.set(image, [x / size, y / size, (x + image.width) / size, (y + image.height) / size]);
      row = Math.max(row, image.height);
      x += image.width + 2;
    }
  });
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sheet);
  return { texture, coords };
}

function makeMesh(gl, atlas) {
  const colours = new Map(),
    buffer = gl.createBuffer();
  let data = new Float32Array(54 * 128),
    cursor = 0,
    count = 0;
  function quad(a, b, c, d, colour, type = 0, u0 = 0, v0 = 0, u1 = 1, v1 = 1) {
    if (cursor + 54 > data.length) {
      const next = new Float32Array(data.length * 2);
      next.set(data);
      data = next;
    }
    if (!colours.has(colour)) colours.set(colour, rgbFloats(colour));
    const [red, green, blue] = colours.get(colour);
    function vertex(pt, u, v) {
      data[cursor++] = pt[0];
      data[cursor++] = pt[1];
      data[cursor++] = pt[2];
      data[cursor++] = red;
      data[cursor++] = green;
      data[cursor++] = blue;
      data[cursor++] = type;
      data[cursor++] = u;
      data[cursor++] = v;
    }
    vertex(a, u0, v0);
    vertex(b, u1, v0);
    vertex(c, u1, v1);
    vertex(c, u1, v1);
    vertex(d, u0, v1);
    vertex(a, u0, v0);
  }
  function brick(x, y, z, w, h, l, col, type = 0) {
    const a = x - w / 2,
      b = x + w / 2,
      g = z - l / 2,
      k = z + l / 2,
      t = y + h;
    const left = rgbFloats(col).map((v) => v * 0.75);
    const shade =
      '#' +
      left
        .map((v) =>
          Math.round(v * 255)
            .toString(16)
            .padStart(2, '0'),
        )
        .join('');
    quad([a, y, g], [b, y, g], [b, t, g], [a, t, g], col, type);
    quad([a, y, k], [b, y, k], [b, t, k], [a, t, k], col, type);
    for (const e of [a, b]) quad([e, y, g], [e, y, k], [e, t, k], [e, t, g], shade, type);
    quad([a, t, g], [b, t, g], [b, t, k], [a, t, k], col);
  }
  function card(pt, image, width, across = 0, up = 0) {
    const height = (width * image.height) / image.width;
    const l = across - width / 2,
      r = across + width / 2;
    quad(
      relative(pt, l, up + height),
      relative(pt, r, up + height),
      relative(pt, r, up),
      relative(pt, l, up),
      '#ffffff',
      1,
      ...atlas.get(image),
    );
  }
  function upload(dynamic = false) {
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data.subarray(0, cursor), dynamic ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW);
    count = cursor / 9;
    cursor = 0;
    if (!dynamic) data = null;
  }
  function draw() {
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    for (const [i, size, start] of [
      [0, 3, 0],
      [1, 3, 3],
      [2, 1, 6],
      [3, 2, 7],
    ]) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, size, gl.FLOAT, false, 36, start * 4);
    }
    gl.drawArrays(gl.TRIANGLES, 0, count);
  }
  return {
    quad,
    card,
    box: brick,
    tower: (...args) => brick(...args, 2),
    upload,
    draw,
    dispose: () => gl.deleteBuffer(buffer),
  };
}

// Keep one WebGL context through restarts and orientation changes.
let worldCanvas;
function trackRenderer(w, h, p, leg) {
  worldCanvas ??= document.createElement('canvas');
  const gl = worldCanvas.getContext('webgl2', { antialias: false, alpha: true });
  if (!gl || gl.isContextLost()) return flatRenderer(w, h, p, leg);
  worldCanvas.width = w;
  worldCanvas.height = h;
  gl.viewport(0, 0, w, h);
  gl.enable(gl.DEPTH_TEST);
  gl.enable(gl.BLEND);
  gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.depthFunc(gl.LEQUAL);
  const program = gpuProgram(gl);
  const uniform = (name) => gl.getUniformLocation(program, name);
  for (const [name, ink] of Object.entries({ haze: p.far, paint: p.mark, lamps: p.lamp, glass: p.glass }))
    gl.uniform3fv(uniform(name), rgbFloats(ink));
  gl.uniform1f(uniform('dark'), p === lights.day ? 0 : p === lights.night ? 1 : 0.37);
  const sprites = scenery(p);
  for (const [d, route, label] of leg.signs) sprites[d] = gantry(p, route, label);
  for (const [d, label] of leg.signals) sprites[d] = gantry(p, '', label, true);
  for (const [d, label] of leg.boards) sprites[d] = placeName(p, label);
  for (const side of [-1, 1])
    sprites['bend' + side] = bitmap(48, 48, (c) => {
      box(c, '#ffce48', 0, 0, 48, 48);
      line(c, p.side, 9, 24 + side * 10, 6, 24 - side * 10, 24, 24 + side * 10, 42);
    });
  if (leg.id === 'mel') essendonSprites(sprites, p);
  for (const j of connections(leg)) if (!j.entry) sprites['j' + j.d] = junctionSign(j);
  const atlas = spriteSheet(gl, sprites);
  const make = () => makeMesh(gl, atlas.coords);
  const towers = make(),
    city = make();
  if (leg.id === 'mel') buildMelbourne(towers, p);
  towers.upload();
  const express = [];
  cityscape(city, leg, p, express);
  if (leg.id === 'mel') southMelbourne(city, leg, p);
  city.upload();
  // Chunk by route distance, retaining the complete interchange in view as
  // the road doubles back on itself. Only traffic changes each frame.
  const sectors = [];
  for (let start = 0; start < leg.length; start += 800) {
    const mesh = make();
    buildSector(mesh, leg, p, sprites, start, Math.min(leg.length + 100, start + 800));
    mesh.upload();
    sectors.push(mesh);
  }
  const moving = make();
  const hero = [bitmap(144, 68, (c) => racer(c, false)), bitmap(144, 68, (c) => racer(c, true))];
  const portrait = w <= h;
  const lens = Math.min(h * 1.025, w * 0.89);

  const horizon = h * (portrait ? 0.36 : 0.417);
  const crest = leg.landmarks.find(([, kind]) => kind === 'bolte')?.[0];

  const skywidth = Math.round(lens * 2 * Math.PI);
  const backdrop = bitmap(skywidth, horizon + 72, (c) => sky(c, skywidth, horizon + 72, p, skywidth * 0.5));
  const locations = ['eye', 'forward', 'lens', 'driver'].map(uniform);
  const panorama = uniform('panorama');
  function draw(c, r, reduced) {
    const d = r.distance,
      pt = station(leg, d);
    const ahead = station(leg, d + 28),
      behind = station(leg, d - 7);
    // Let the driver look into the turn. Open up the view as the
    // viaduct takes off, then ease back down through the braid.
    const viaduct = ease(clamp((pt.y - 4) / 11, 0, 1)) * ease(clamp((9000 - d) / 900, 0, 1));
    const speed = reduced ? 0 : r.speed / topSpeed;
    // Tighten the view on the uphill straight, then open it out again
    // for the city reveal at the towers. Keep the car at the same baseline.
    const climb = reduced || !crest ? 0 : ease(clamp((d - crest + 850) / 270, 0, 1)) * ease(clamp((crest - d) / 245, 0, 1));
    const f = lens * (1 - 0.065 * speed - 0.085 * viaduct + 0.08 * climb);
    const back = (portrait ? 5.7 : 6.4) + viaduct * 1.18;
    const skyline = horizon - h * (viaduct * (portrait ? 0.027 : 0.044) + 0.035 * climb);
    const eyeHeight = (((portrait ? 0.72 : 0.835) * h - skyline) * back) / f;
    const heading = Math.atan2(ahead.x - behind.x, ahead.z - behind.z) + r.yaw * 0.36;
    const dx = Math.sin(heading),
      dz = Math.cos(heading);
    const yaw = { ...pt, dx, dz };
    const grade = (ahead.y - behind.y) / 35;
    const pitch = (elevation(leg, d + 5) - elevation(leg, d - 50)) / 55;
    const cy = skyline + pitch * f * 0.28;
    const offset = r.x * (portrait ? 0.91 : 0.8) - speed * r.yaw * 1.4;
    gl.uniform3fv(locations[0], relative(yaw, offset, eyeHeight - grade * back, -back));
    gl.uniform2f(locations[1], dx, dz);
    gl.uniform3f(locations[2], (2 * f) / w, (2 * f) / h, 1 - (2 * cy) / h);
    gl.uniform2f(locations[3], r.x - section(leg, d).centre, d);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    if (d < 11500) {
      gl.uniform1f(panorama, ease(clamp((d - 3600) / 750, 0, 1)));
      towers.draw();
      gl.uniform1f(panorama, 0);
      city.draw();
    }
    const index = Math.floor(d / 800);
    for (let i = Math.max(0, index - 2); i < Math.min(sectors.length, index + 4); i++) sectors[i].draw();
    for (let i = r.first; i < r.traffic.length; i++) {
      const car = r.traffic[i],
        z = car.d + r.flow,
        gap = z - d;
      if (gap > 450) break;
      if (car.wrecked || gap < -3 || (r.grace && gap < 3)) continue;
      const x = trafficX(leg, car, z);
      if (x === null) continue;
      const size = 2.08 + clamp(gap / 160, 0, 0.65);
      const pos = station(leg, z);
      moving.card(pos, sprites['car' + car.model + car.paint], size, x);
      moving.quad(
        relative(pos, x - 1.06, 0.04, -0.18),
        relative(pos, x + 1.06, 0.04, -0.18),
        relative(pos, x + 1.06, 0.04, 3),
        relative(pos, x - 1.06, 0.04, 3),
        '#15132a',
      );
    }
    passingTraffic(moving, leg, express, r, pt, p);
    essendonTraffic(moving, leg, p, r);
    moving.upload(true);
    moving.draw();
    // The sun stays in the west as the road turns beneath the camera.
    c.save();
    if (speed) {
      const roll = -speed * (bend(leg, d) * 0.012 + r.yaw * 0.042);
      c.translate(w / 2, h / 2);
      c.rotate(roll);
      const zoom = 1 + Math.abs(roll) * Math.max(w / h, h / w);
      c.scale(zoom, zoom);
      c.translate(-w / 2, -h / 2);
    }
    box(c, p.sky[0], 0, 0, w, h);
    box(c, p.land, 0, cy, w, h);
    const shift = Math.round(w * 0.5 - skywidth * 0.5 - lens * (heading + 1.02));
    for (const x of [shift - skywidth, shift, shift + skywidth])
      c.drawImage(backdrop, x, Math.round(cy - backdrop.height) + 1);
    for (const flight of leg.flights) {
      // The first approach is the 3D aircraft over the freeway at Essendon.
      if (leg.id === 'mel' && flight === leg.flights[0]) continue;
      const t = (d - flight) / 1200 + 0.5;
      if (t >= 0 && t <= 1) jet(c, w * (t * 1.4 - 0.2), cy - h * (0.24 - 0.14 * t), h * (0.14 + 0.14 * t), p.side);
    }
    c.drawImage(worldCanvas, 0, 0);
    c.restore();
    effects(c, hero, w / 2 + ((r.x - offset) * f) / back, cy + (eyeHeight / back - grade) * f, f / back, r, reduced, w, h, p);
  }
  draw.dispose = () => {
    for (const mesh of [towers, city, moving, ...sectors]) mesh.dispose();
    gl.deleteTexture(atlas.texture);
    gl.deleteProgram(program);
  };
  draw.webgl = true;
  return draw;
}
