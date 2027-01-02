// Batch static parts by material. A house with hundreds of individual timbers,
// shingles and panes still costs one draw call.
const Models = (() => {
  const T = THREE,
    { PI, cos, sin } = Math;
  const cube = new T.BoxGeometry(),
    ball = new T.IcosahedronGeometry(1, 0),
    round = new T.IcosahedronGeometry(1, 1);
  const cylinders = new Map();
  const timber = 0x5a3725,
    lightWood = 0x966139,
    dark = 0x392922,
    stone = 0x988877;
  const tunics = [0x9c3e2f, 0x607943, 0x457588, 0xc8983e, 0x983b4b, 0x596097, 0x54827b, 0x92533f];
  // Madder, weld and woad, with undyed wool and deeper overdyes.
  const dyes = [
    0xae3740, 0xc28028, 0x245788, 0x904870, 0x397d70, 0xc05f40,
    0x4e5f3b, 0x74402e, 0x7b894e, 0xab8850, 0x577385, 0x8d513f,
    0x53355f, 0x335259, 0x465284, 0x783844, 0x587162, 0x836982,
  ];
  const hair = [0x452c21, 0x78412a, 0xaf6b37, 0x352625, 0xc39452];
  const skin = [0xe7aa7d, 0xbf7e56, 0xd79a6e, 0x975b42];
  class Batch {
    constructor(mat) {
      this.mat = mat;
      this.vertices = [];
      this.colors = [];
      this.normals = [];
    }
    shape(geo, c, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0) {
      const color = new T.Color(c);
      const m = new T.Matrix4()
        .makeRotationFromEuler(new T.Euler(rx, ry, rz, 'YXZ'))
        .scale(new T.Vector3(w, h, d))
        .setPosition(x, y, z);
      const normal = new T.Matrix3().getNormalMatrix(m);
      const v = new T.Vector3();
      for (let i = 0; i < (geo.index || geo.attributes.position).count; i++) {
        const n = geo.index ? geo.index.getX(i) : i;
        v.fromBufferAttribute(geo.attributes.position, n).applyMatrix4(m);
        this.vertices.push(v.x, v.y, v.z);
        v.fromBufferAttribute(geo.attributes.normal, n).applyNormalMatrix(normal);
        this.normals.push(v.x, v.y, v.z);
        this.colors.push(color.r, color.g, color.b);
      }
    }
    box(...args) {
      this.shape(cube, ...args);
    }
    orb(c, x, y, z, w, h = w, d = w, smooth = false) {
      this.shape(smooth ? round : ball, c, x, y, z, w, h, d);
    }
    pole(c, x, y, z, r, h, t = r, n = 8, rx = 0, ry = 0, rz = 0) {
      const ratio = t / r,
        key = n + ':' + ratio;
      if (!cylinders.has(key)) cylinders.set(key, new T.CylinderGeometry(ratio, 1, 1, n));
      this.shape(cylinders.get(key), c, x, y, z, r, h, r, rx, ry, rz);
    }
    beam(c, a, b, r) {
      const start = new T.Vector3(...a),
        end = new T.Vector3(...b);
      const dir = end.clone().sub(start),
        len = dir.length();
      const mid = start.lerp(end, 0.5);
      const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), dir.normalize());
      const e = new T.Euler().setFromQuaternion(q, 'YXZ');
      this.box(c, mid.x, mid.y, mid.z, r, len, r, e.x, e.y, e.z);
    }
    triangle(c, a, b, d, normal) {
      const color = new T.Color(c);
      const n =
        normal || new T.Triangle(...[a, b, d].map((v) => new T.Vector3(...v))).getNormal(new T.Vector3());
      for (const v of [a, b, d]) {
        this.vertices.push(...v);
        this.colors.push(color.r, color.g, color.b);
        this.normals.push(n.x, n.y, n.z);
      }
    }
    cloth(c,a,b,tip,hanging=false) {
      const start=this.vertices.length/3;
      this.triangle(c,a,b,tip);
      this.triangle(c,b,a,tip);
      (this.flags??=[]).push({start,hanging,phase:a[0]*1.7+a[2]*3,length:Math.hypot(
        tip[0]-(a[0]+b[0])/2,tip[1]-(a[1]+b[1])/2,tip[2]-(a[2]+b[2])/2)});
    }
    mesh(cast = true) {
      const g = new T.BufferGeometry();
      for (const [attr, array] of [
        ['position', this.vertices],
        ['normal', this.normals],
        ['color', this.colors],
      ])
        g.setAttribute(attr, new T.Float32BufferAttribute(array, 3));
      const mesh = new T.Mesh(g, this.mat);
      if (this.flags) mesh.userData.flags=this.flags;
      mesh.castShadow = cast;
      mesh.receiveShadow = true;
      return mesh;
    }
  }
  function fence(batch, a, b, h = 0.49) {
    const count = Math.ceil(Math.hypot(b[0] - a[0], b[2] - a[2]) / 0.97);
    let prev;
    for (let i = 0; i <= count; i++) {
      const [x, y, z] = a.map((v, j) => v + ((b[j] - v) * i) / count);
      batch.box(lightWood, x, y + h * 0.42, z, 0.076, h * 1.25, 0.076, 0.03, 0, 0.025 * sin(i * 5));
      if (prev)
        for (const k of [0.34, 0.81])
          batch.beam(timber, [prev[0], prev[1] + h * k, prev[2]], [x, y + h * k, z], 0.052);
      prev = [x, y, z];
    }
  }
  function barrel(b, x, y, z) {
    b.pole(lightWood, x, y + 0.205, z, 0.155, 0.41, 0.16, 10);
    for (const h of [0.06, 0.32]) b.pole(dark, x, y + h, z, 0.165, 0.037, 0.165, 10);
  }
  function windowPane(b, x, y, z, w = 0.36, side = 0, shutter = 0x795339, facing = 1) {
    function pane(c, dx, dy, dz, sx, sy, sz) {
      b.box(
        c,
        x + (side ? side * dz : dx),
        y + dy,
        z + (side ? dx : dz * facing),
        side ? sz : sx,
        sy,
        side ? sx : sz,
      );
    }
    pane(dark, 0, 0, 0.012, w + 0.072, 0.57, 0.06);
    pane(0x695a43, 0, 0, 0.05, w, 0.49, 0.02);
    for (const sign of [-1, 1]) {
      pane(timber, sign * w * 0.5, 0, 0.064, 0.043, 0.54, 0.05);
      pane(shutter, sign * w * 0.79, 0, 0.025, w * 0.42, 0.49, 0.04);
    }
    pane(timber, 0, 0, 0.072, 0.026, 0.47, 0.024);
    pane(timber, 0, 0.035, 0.072, w, 0.035, 0.024);
    pane(lightWood, 0, -0.29, 0.064, w + 0.13, 0.068, 0.15);
  }
  function roof(b, w, d, y, rise, palette, roll, thatch = false) {
    const run = w / 2 + 0.22,
      len = Math.hypot(run, rise),
      pitch = Math.atan2(rise, run);
    for (const sign of [-1, 1]) {
      b.box(dark, (sign * run) / 2, y + rise / 2, 0, len + 0.1, 0.13, d + 0.46, 0, 0, -sign * pitch);
      if (thatch) {
        for (let j = 0; j < 32; j++) {
          const z = (j / 31 - 0.5) * (d + 0.45),
            length = len + 0.24 + roll() * 0.16;
          b.pole(
            palette[j % palette.length],
            sign * run * 0.55,
            y + rise * 0.53,
            z,
            0.17,
            length,
            0.11,
            7,
            0,
            0,
            sign * (PI / 2 - pitch),
          );
        }
      }
      const rows = thatch ? 0 : 11,
        cols = 10;
      for (let i = 0; i < rows; i++) {
        const k = (i + 0.5) / rows;
        for (let j = 0; j < cols; j++) {
          const z = ((j + 0.5) / cols - 0.5) * (d + 0.45);
          b.box(
            palette[Math.floor(roll() * palette.length)],
            sign * (run * k + 0.055),
            y + rise * (1 - k) + 0.09,
            z,
            len / rows + 0.042,
            0.087 + roll() * 0.024,
            (d + 0.46) / cols,
            0,
            0,
            -sign * (pitch - 0.09),
          );
        }
      }
      for (const s of [-1, 1])
        b.beam(
          timber,
          [0, y + rise + 0.09, s * (d / 2 + 0.236)],
          [sign * (run + 0.09), y - 0.04, s * (d / 2 + 0.236)],
          0.105,
        );
    }
    b.box(palette[1], 0, y + rise + 0.13, 0, 0.18, 0.16, d + 0.56);
  }
  function quarry(b, roll) {
    const rock = [0x666c76, 0x858890, 0x96989e, 0x6e7176];
    // Stepped cut face, dressed blocks and a timber lifting derrick.
    for (let i = -2; i <= 2; i++)
      for (let j = 0; j < 3; j++) {
        b.orb(
          rock[(i + j + 4) % 4],
          i * 0.82,
          j * 0.79,
          -0.58 - j * 0.47,
          0.98,
          0.99 + roll() * 0.84,
          1.23,
          true,
        );
        b.box(
          rock[(i + j + 6) % 4],
          i * 0.82,
          0.21 + j * 0.74,
          -0.31 - j * 0.36,
          0.8,
          0.8,
          1.2,
          0,
          roll() * 0.13,
        );
      }
    for (let j = 0; j < 5; j++)
      b.box(rock[j % 4], 1.13 + (j % 2) * 0.55, 0.164 + Math.floor(j / 2) * 0.33, 0.93, 0.54, 0.32, 0.58);
    b.box(timber, -1.19, 1.37, 0.9, 0.16, 2.81, 0.16);
    b.beam(lightWood, [-1.19, 0.55, 0.9], [0.35, 2.3, 1.17], 0.14);
    b.beam(timber, [-1.19, 2.68, 0.9], [0.35, 2.3, 1.17], 0.067);
    b.box(0x715134, 0.35, 1.54, 1.17, 0.032, 1.57, 0.032);
    b.box(rock[2], 0.35, 0.64, 1.17, 0.56, 0.37, 0.55);
    b.box(0x59402d, 0.35, 0.64, 1.17, 0.052, 0.394, 0.576);
  }
  function forge(b, roll) {
    // Open-front stone smithy. A stepped flue rises through the slate roof.
    const iron = 0x393639;
    b.box(stone, 0, 0.02, 0, 2.64, 0.32, 2.22);
    b.box(0x726758, 0, 0.82, -0.84, 2.57, 1.6, 0.38);
    for (const side of [-1, 1]) {
      b.box(timber, side * 1.12, 0.83, 0.91, 0.15, 1.66, 0.15);
      b.beam(timber, [side * 1.12, 1.16, 0.91], [side * 0.66, 1.57, 0.91], 0.1);
      b.box(timber, 0, 1.6, side * 0.91, 2.55, 0.16, 0.19);
      b.box(timber, side * 1.12, 1.55, 0, 0.15, 0.16, 2.16);
    }
    roof(b, 2.42, 2.04, 1.56, 0.88, [0x4e5155, 0x6a6966, 0x51545a, 0x605c5b], roll);
    b.box(0x80533d, -0.5, 0.46, -0.38, 1.11, 0.84, 1);
    b.box(iron, -0.5, 0.72, -0.04, 0.79, 0.45, 0.45);
    b.box(0xa3694e, -0.5, 1.01, -0.38, 1.18, 0.24, 0.95);
    b.box(0x90503a, -0.5, 1.25, -0.38, 0.95, 0.29, 0.77);
    b.box(0x935d46, -0.5, 2.26, -0.38, 0.62, 1.86, 0.56);
    b.box(0x704b3a, -0.5, 3.14, -0.38, 0.75, 0.19, 0.68);
    b.box(iron, -0.5, 0.49, 0.23, 1.03, 0.11, 0.5);
    for (let i = 0; i < 28; i++)
      b.orb(
        [0xf4701f, 0xffb037, 0xb13512][i % 3],
        -0.82 + roll() * 0.64,
        0.57 + roll() * 0.055,
        roll() * 0.36,
        0.076,
      );
    b.pole(timber, 0.46, 0.31, 0.78, 0.26, 0.41, 0.225);
    b.box(iron, 0.46, 0.56, 0.78, 0.44, 0.07, 0.28);
    b.box(iron, 0.46, 0.66, 0.78, 0.24, 0.18, 0.17);
    b.box(iron, 0.5, 0.77, 0.78, 0.57, 0.1, 0.26);
    b.pole(iron, 0.09, 0.759, 0.78, 0.12, 0.34, 0.015, 10, 0, 0, PI / 2);
    b.box(lightWood, 0.67, 0.866, 0.8, 0.067, 0.068, 0.51, 0, -0.25);
    b.box(iron, 0.62, 0.877, 1, 0.23, 0.125, 0.12, 0, -0.25);
    for (let i = 0; i < 4; i++)
      b.beam(iron, [0.64 + i * 0.12, 0.15, -0.36], [0.46 + i * 0.13, 1.44, -0.6], 0.045);
    return [-0.5, 3.2, -0.38];
  }
  function oven(b, x, z) {
    b.pole(0x965b41, x, 0.32, z, 0.58, 0.83, 0.55, 12);
    b.orb(0xb56945, x, 0.74, z, 0.6, 0.55, 0.56, true);
    b.box(0xa85936, x, 1.28, z - 0.16, 0.36, 1.17, 0.38);
    b.box(0x814b36, x, 1.88, z - 0.16, 0.45, 0.13, 0.44);
    b.pole(0x362520, x, 0.64, z + 0.49, 0.27, 0.22, 0.27, 14, PI / 2);
    for (let i = 0; i <= 8; i++) {
      const a = (i * PI) / 8;
      b.box(0xd09868, x + 0.324 * cos(a), 0.64 + 0.324 * sin(a), z + 0.56, 0.15, 0.115, 0.15, 0, 0, a);
    }
    b.box(stone, x, 0.51, z + 0.51, 0.96, 0.13, 0.38);
    for (let i = -1; i <= 1; i++) b.orb(0xd58634, x + i * 0.144, 0.602, z + 0.61, 0.09, 0.061, 0.089);
  }
  function awning(b, w, z, tint) {
    for (const side of [-1, 1]) b.box(timber, side * w * 0.47, 0.67, z + 0.66, 0.059, 1.4, 0.059);
    for (let i = 0; i < 9; i++) {
      const x = ((i - 4) * w) / 9,
        c = i % 2 ? 0xffe5b5 : tint;
      b.box(c, x, 1.432, z + 0.33, w / 9, 0.05, 0.83, 0.27);
      b.box(c, x, 1.244, z + 0.72, w / 9, 0.156, 0.054);
    }
  }
  function homestead(b,s,map,house,group) {
    const {w,rear,back,front,crop,dock,surface,fence:style}=map.gardens[s.id];
    const base=map.ground(s.x,s.z);
    const ground=(u,z)=>{
      const p=Land.box(s,0,0,u,z);
      return map.level(p.x,p.z)-base;
    };
    const pos=([u,z])=>[u,ground(u,z),z];
    for(const rail of map.rails.filter(r=>r.id===s.id)){
      const [a,c]=rail.ends.map(pos);
      if(!style) { fence(b,a,c,0.38); continue; }
      const n=Math.ceil(Math.hypot(a[0]-c[0],a[2]-c[2])/(style===1 ? 0.26 : 0.14));
      if(style===2) for(const h of [0.09,0.26])
        b.beam(timber,[a[0],a[1]+h,a[2]],[c[0],c[1]+h,c[2]],0.047);
      for(let j=0;j<=n;j++) {
        const [x,y,z]=a.map((v,k)=>v+(c[k]-v)*j/n);
        if (style===1) b.orb(j%3 ? 0x556335 : 0x728045,x,y+0.17,z,0.194,0.27+0.04*cos(j),0.18,true);
        else if(style===2) b.box(0xb38d65,x,y+0.165,z,0.085,0.496+sin(j)*0.033,0.08);
        else for(let k=0;k<2;k++) b.box((j+k)%3 ? 0x958379 : 0xb4a690,x,y+0.055+k*0.138,z,0.16,0.151,0.158);
      }
    }
    // Keep the route from the back door to the bench or landing open.
    const h=back-rear, z=-rear-h*0.59;
    const edge=group.userData.gardenEdge??=[];
    // Reserve the enclosed plot for its household. On shallow plots
    // without a fence only the beds themselves occupy the roadside.
    if (h>0.6) edge.push(Land.box(s,w,h/2,0,-rear-h/2));
    const hue=[0xeabe58,0xc84a53,0xdb8c2b,0x9472bd,0xf3dec5,0xb83f58][crop];
    const x=w*0.62;
    const deckY=surface-base;
    if (dock) {
      const n=Math.ceil((dock-rear+0.36)/0.17);
      for(let i=0;i<n;i++){
        const at=-rear-i*0.17;
        b.box(i%3?lightWood:timber,0,deckY-0.04,at,0.89,0.08,0.165);
        if(i%4===1 || i===n-1) for(const side of [-1,1]){
          const y=ground(0,at);
          b.pole(timber,side*0.402,(y+deckY)/2,at,0.047,Math.abs(deckY-y)+0.29);
        }
      }
    }
    for(const side of [-1,1]){
      const u=side*x, y=ground(u,z);
      if (h<=0.6) edge.push(Land.box(s,0.2,h*0.31,u,z));
      if (!dock && side===1 && h>=0.91) {
        b.box(lightWood,u,y+0.195,z,0.31,0.06,0.64);
        for(const j of [-1,1]) b.box(timber,u,y+0.08,z+0.23*j,0.23,0.25,0.061);
        b.box(timber,u+0.134,y+0.296,z,0.045,0.22,0.65);
      } else if (crop===5 && h>1 && !dock) {
        // A fruit espalier against the fence.
        for(let j=-2;j<=2;j++){
          b.pole(timber,u,y+0.31,z+j*0.15,0.027,0.79);
          b.orb(0x64843a,u,y+0.54,z+j*0.15,0.16,0.27,0.165);
          b.orb(hue,u+0.14,y+0.53+sin(j)*0.13,z+j*0.15,0.05);
        }
      } else {
        const depth=Math.min(h*0.62,1.17);
        b.box(0x67452d,u,y+0.018,z,0.36,0.149,depth);
        for(const j of [-1,1]) b.box(timber,u+j*0.18,y+0.054,z,0.033,0.164,depth);
        for(let i=0;i<Math.max(2,Math.floor(depth/0.145));i++) {
          const v=z-depth/2+0.081+i*0.144;
          const top=y+0.167+(crop%3)*0.052;
          b.orb(crop===3 ? 0x49765c : 0x799241,u,top,v,0.145,top-y-0.037,0.107);
          if (crop!==0) b.orb(hue,u+0.04*sin(i),2*top-y-0.073,v,0.067);
        }
      }
    }
    if ((house.keeper+s.id)%2 && front-rear>0.68) {
      const u=-w*0.77, y=ground(u,front-0.22);
      edge.push(Land.box(s,0.14,0.14,u,front-0.22));
      b.pole(0xa66042,u,y+0.099,front-0.22,0.097,0.261,0.155);
      for(let j=0;j<7;j++)
        b.orb(j%2?hue:0x688047,u+sin(j)*0.088,y+0.28+0.05*sin(j),front-0.22+0.09*cos(j),0.082);
    }
  }
  function garden(b, s, house, keeper, side, x, z, accent) {
    const grow = Land.random(house.keeper * 8653 + s.id * 21);
    const taste = keeper?.trait ?? s.id % 3;
    const bloom = [0xc23c48, 0xe09134, 0x8271ab, 0xf6e4d4][house.keeper % 4];
    // Social households keep a seat by the gate. Others grow herbs or flowers.
    if (taste === 0) {
      b.box(lightWood, x, 0.253, z, 0.83, 0.09, 0.29);
      for (const dx of [-0.31, 0.31]) b.box(timber, x + dx, 0.08, z, 0.09, 0.36, 0.19);
      b.box(accent, x, 0.395, z - 0.132, 0.84, 0.24, 0.057);
    } else {
      b.box(0x69452c, x, 0.025, z, 0.87, 0.225, 0.44);
      for (const sign of [-1, 1]) b.box(timber, x, 0.056, z + sign * 0.215, 0.9, 0.205, 0.048);
      for (let i = 0; i < 12; i++) {
        const u = x + ((i % 6) - 2.5) * 0.136;
        const v = z + (i < 6 ? -0.092 : 0.092);
        const y = 0.19 + grow() * (taste === 1 ? 0.061 : 0.152);
        b.orb(i % 2 ? 0x608045 : 0x758d34, u, y, v, 0.112, y * 0.63, 0.105);
        if (taste === 2) b.orb(i % 3 ? bloom : 0xf5d280, u, y * 1.62, v, 0.063);
      }
    }
    if (house.improved & 4) {
      for (const dx of [-0.42, 0.42]) b.box(lightWood, x + dx, 0.67, z, 0.063, 1.48, 0.063);
      for (const dz of [-0.14, 0.14]) b.box(timber, x, 1.39, z + dz, 1.04, 0.069, 0.072);
      for (let i = 0; i < 20; i++) {
        const u = x + (i < 9 ? side * 0.42 : grow() - 0.5);
        const v = z + grow() * 0.28 - 0.14;
        const y = i < 9 ? 0.15 + i * 0.15 : 1.42 + grow() * 0.08;
        b.orb(i % 2 ? 0x416336 : 0x63803d, u, y, v, 0.155, 0.16, 0.147);
        b.orb(bloom, u, y + 0.045, v + 0.124, 0.064);
      }
    }
  }
  // Four slopes meet on a short ridge. Each course overlaps the previous
  // one, including the triangular ends, so the hips have a broken edge.
  function hipRoof(b, w, d, y, rise, palette, roll) {
    const ridge = w * 0.232;
    const point = (u, v, t) => [
      u * (ridge + t * (w / 2 + 0.24 - ridge)),
      y + rise * (1 - t) + 0.09,
      v * t * (d / 2 + 0.24),
    ];
    for (const side of [-1, 1]) {
      for (let i = 0; i < 10; i++) {
        const t = i / 10, end = t + 0.108;
        for (let j = 0; j < 14; j++) {
          const left = j / 7 - 1, right = left + 1 / 7;
          for (const lateral of [false, true]) {
            const at = (x, f) => lateral ? point(side, -side * x, f) : point(side * x, side, f);
            const a = at(left, t), c = at(right, t);
            const e = at(left, end), f = at(right, end);
            const tile = palette[Math.floor(roll() * palette.length)];
            b.triangle(tile, a, e, f);
            if (i || !lateral) b.triangle(tile, a, f, c);
          }
        }
      }
      b.box(timber, 0, y + 0.022, side * (d / 2 + 0.21), w + 0.48, 0.137, 0.088);
      b.box(timber, side * (w / 2 + 0.21), y + 0.022, 0, 0.088, 0.137, d + 0.48);
      for (const z of [-1, 1])
        b.beam(palette[1], point(side, z, 0), point(side, z, 1), 0.126);
    }
    b.box(palette[0], 0, y + rise + 0.1, 0, ridge * 2 + 0.1, 0.135, 0.153);
  }
  function dormer(b, x, y, z, plaster, palette, shutters) {
    b.box(plaster, x, y + 0.232, z - 0.32, 0.733, 0.717, 0.64);
    b.triangle(plaster, [x - 0.37, y + 0.59, z], [x + 0.37, y + 0.59, z], [x, y + 0.943, z]);
    for (const side of [-1, 1]) {
      b.box(palette[1], x + side * 0.23, y + 0.738, z - 0.32, 0.718, 0.104, 0.94, 0, 0, -side * 0.72);
      b.box(timber, x + side * 0.35, y + 0.24, z, 0.072, 0.691, 0.086);
    }
    windowPane(b, x, y + 0.284, z, 0.29, 0, shutters);
  }
  // Keep the threshold and garden path clear. The cask sits at the
  // back corner opposite the scullery. Wall fittings stay under the eaves.
  function cottageDetails(b,s,house,w,front,h,side,door,accent,wear) {
    const bits=house.improved, x=-side*(w/2-0.214), edge=w/2;
    const faded=new T.Color(accent).lerp(new T.Color(0xc7af86),wear*0.072);
    if (bits & 8) {
      b.box(timber,edge+0.06,0.95,0,0.12,0.58,0.54);
      b.box(faded,edge+0.13,0.95,0,0.03,0.51,0.47);
      b.box(0xf4d788,edge+0.15,0.95,0,0.026,0.231,0.231,PI/4);
      b.orb(accent,edge+0.176,0.95,0,0.04,0.08,0.08);
    }
    if (bits & 16) {
      barrel(b,x,0,-front-0.211);
      b.pole(0x68848d,x,0.416,-front-0.211,0.145,0.014,0.145,10);
      b.beam(lightWood,[x,h,-front-0.14],[x,0.48,-front-0.2],0.065);
    }
    if (bits & 32) {
      const sill=-side*w*0.241, z=-front-0.174;
      b.box(faded,sill,0.49,z,0.646,0.167,0.217);
      for(let i=-2;i<=2;i++) {
        b.orb(i%2?0x465534:0x687942,sill+0.115*i,0.607,z,0.101);
        b.orb([0xb95147,0xf2c350,0xe8dbea][(s.id+i+3)%3],sill+0.115*i,0.663,z-0.052,0.065);
      }
    }
    if (bits & 64) {
      const u=door-side*0.448, z=front+0.184;
      b.box(dark,u,1.079,z,0.045,0.049,0.395);
      b.pole(0xffce67,u,0.904,z+0.132,0.117,0.21,0.094,6);
      b.pole(dark,u,1.03,z+0.132,0.144,0.116,0.04,6);
      b.pole(dark,u,0.79,z+0.132,0.128,0.048,0.12,6);
    }
    if (bits & 256) {
      for(const z of [-0.49,0,0.49]) b.box(timber,-edge-0.06,h*0.46,z,0.069,h*0.92,0.066);
      const grow=Land.random(s.id*1751);
      for(let i=0;i<15+wear*3;i++) {
        const a=i*0.83, y=0.19+grow()*(h-0.27), z=0.52*sin(a);
        b.orb(i%2?0x476039:0x768141,-edge-0.12,y,z,0.105,0.175,0.186);
        if (!(i%4)) b.orb(0x493652,-edge-0.202,y-0.08,z,0.059,0.113,0.068);
      }
    }
  }
  function cottage(b, s, roll, house, kind, wear, keeper, group) {
    const inn = s.type === 'The Stag Inn',
      baker = s.type === 'Bakehouse',
      shop = s.type !== 'Cottage';
    // Architecture is tied to the plot. Occupants bring new colours and furnishings.
    const {style,cross,w,d} = Land.dimensions(s,roll);
    const tall = inn || (!shop && [1, 4, 6, 9, 11, 12, 14, 17].includes(style));
    const hipped = [5, 6, 12, 15].includes(style);
    const jetty = style === 9 || style === 11 ? 0.19 : 0;
    const high = kind === 1;
    const thatch = !high && !shop && [0, 2, 5, 7, 13, 16].includes(style);
    const accent = house?.keeper ? tunics[house.keeper % tunics.length] : 0x76432c;
    const plain = !shop && [0, 3, 5, 14, 15, 16].includes(style);
    const span = cross ? d : w,
      length = cross ? w : d;
    const h = style === 11 ? 3.14 : style === 16 ? 1.29 : tall ? 2.34 + roll() * 0.26 : 1.34 + roll() * 0.37,
      r = span * (style === 10 ? 0.325 : style === 7 ? 0.76 : style === 8 ? 0.59 : thatch ? 0.62 : 0.38 + roll() * 0.23);
    const door = shop || style === 0 ? 0 : (roll() < 0.5 ? -1 : 1) * w * (0.17 + roll() * 0.085);
    const gardenSide = door > 0 ? -1 : 1;
    const flueSide = roll() < 0.5 ? -1 : 1;
    const flue = shop ? [-0.28, -0.22] : style === 8 ? [0.29, -0.18] :
      [flueSide * (0.08 + 0.28 * roll()), roll() * 0.68 - 0.34];
    const lime =
      high && !shop
        ? [0xacaeab, 0xc1bba7, 0xd6cdba][style % 3]
        : baker
          ? 0xffe4b4
          : style === 3
            ? 0xb4a899
            : [0xf2dfbe, 0xddd1b3, 0xffefcd, 0xe4bf9f, 0xdfd3a7][(s.id + style) % 5];
    const exposure=(s.id+style*7+kind)%3;
    const limewash = [0xd6b681, 0xd9cbb6, 0xdbc29f, 0xe9d5a9, 0xb68161, 0xb3c2b3, 0xb6aa95, 0xffe8cb];
    const plaster = new T.Color(style >= 10 ? limewash[style - 10] : !high && style === 9 ? 0xe8b29b :
      !high && style === 8 ? 0xd4d9bd : lime).lerp(new T.Color([0x9e8e71,0xc69f77,0x7e8473][exposure]), wear * 0.081);
    const palettes = [
      [0xa44c2c, 0xb05733, 0xc16b42, 0xaf5232, 0xa95532],
      [0x6a5f55, 0x756454, 0x67564b, 0x6f5d52],
      [0xa47a40, 0xaf824b, 0xbb8e56, 0xb78a52],
      [0x88432d, 0x98492f, 0x92452a, 0xa34b2e],
    ];
    const tiles =
      high && !baker
        ? style % 2
          ? [0x465368, 0x515f71, 0x5c6471, 0x526477]
          : [0x525459, 0x6c6767, 0x5f616a]
        : palettes[inn ? 1 : baker ? 0 : thatch ? 2 : [0, 1, 3][(s.id + style) % 3]];
    const palette = tiles.map((c) => new T.Color(c).lerp(new T.Color([0x655e45,0xb5a187,0x58614c][exposure]), wear * 0.092));
    b.box(stone, 0, -0.13, 0, w + 0.09, 0.75, d + 0.08);
    b.box(plaster, 0, h / 2 + 0.09, 0, w, h - 0.17, d);
    if (jetty) {
      b.box(plaster, 0, (h + 1.33) / 2, 0, w, h - 1.33, d + jetty * 2);
      for (const side of [-1, 1]) {
        const z = side * (d / 2 + jetty);
        for (let i = -3; i <= 3; i++) {
          const x = i * w * 0.154;
          b.box(timber, x, 1.31, z - side * 0.117, 0.087, 0.12, 0.399);
          if (i % 3 === 0) b.box(timber, x, 1.86, z, 0.091, 1.08, 0.115);
        }
        b.box(timber, 0, 1.392, z, w + 0.08, 0.112, 0.125);
      }
    }
    // A longhouse has its ridge parallel to the road. Rotate the roof
    // and both gables together, leaving the street entrance in place.
    if (style === 10) {
      // Paired gables, with a shared gutter and a separate loft over each bay.
      for (const sign of [-1, 1]) {
        const x = sign * w / 4;
        const bay = new Batch(b.mat);
        roof(bay, w / 2, d, h, r, palette, roll);
        for (const end of [-1, 1]) {
          const z = end * d / 2;
          bay.triangle(plaster, [-end*w/4, h, z], [end*w/4, h, z], [0, h+r, z]);
          for (const side of [-1, 1]) bay.beam(timber, [side*w/4,h,z], [0,h+r,z], 0.095);
        }
        windowPane(bay, 0, h+0.29, d/2, 0.28, 0, accent);
        const wing = bay.mesh();
        wing.position.x = x;
        group.add(wing);
      }
    } else if (hipped) hipRoof(b, w, d, h, r, palette, roll);
    else {
      const start = b.vertices.length;
      for (const sign of [-1, 1]) {
        const z = sign * (length / 2 + jetty + 0.003);
        b.triangle(
          plaster,
          [(-sign * span) / 2, h - 0.02, z],
          [(sign * span) / 2, h - 0.02, z],
          [0, h + r, z],
        );
        b.box(timber, 0, h + r * 0.46, z, 0.13, r, 0.12);
        for (const side of [-1, 1]) {
          if (!plain) b.beam(timber, [side * span * 0.415, h, z], [0, h + r * 0.82, z], 0.089);
          if (!high) b.box(timber, side * span * 0.25, h + r * 0.23, z, 0.074, r * 0.45, 0.08);
        }
      }
      roof(b, span, length + 2 * jetty, h, r, palette, roll, thatch);
      if (cross) {
        for (const data of [b.vertices, b.normals]) {
          for (let i = start; i < data.length; i += 3) {
            const x = data[i];
            data[i] = data[i + 2];
            data[i + 2] = -x;
          }
        }
      }
    }
    const shutters = shop ? 0x795339 : accent;
    const front = d / 2;
    if (style === 11) {
      b.box(timber, 0, 2.36, front + jetty, w, 0.096, 0.128);
      for (const side of [-1, 1]) {
        windowPane(b, side * 0.337, 2.724, front + jetty, 0.328, 0, accent);
        b.beam(timber, [side * 0.77, 2.4, front + jetty], [0, 3.14, front + jetty], 0.067);
      }
    } else if (style === 12) {
      // An octagonal stair turret with a pointed cap.
      const x = gardenSide * (w / 2 - 0.188), z = front - 0.23;
      b.pole(stone, x, 1.45, z, 0.523, 3.12, 0.466, 8);
      b.pole(timber, x, 2.99, z, 0.525, 0.14);
      b.pole(palette[0], x, 3.65, z, 0.644, 1.24, 0.01, 8);
      b.orb(0xca9c4c, x, 4.28, z, 0.078);
      for (const y of [0.78, 1.89, 2.63]) b.box(dark, x, y, z + 0.465, 0.091, 0.361, 0.075);
    } else if (style === 13) {
      const x = gardenSide * 0.541;
      dormer(b, x, h + 0.07, front + 0.193, plaster, palette, shutters);
      for (const side of [-1, 1]) {
        b.beam(timber, [side * w/2, 0.14, front], [side * w*0.305,h,front], 0.13);
        b.pole(0x92704a, side * w/2, h + r, 0, 0.056, 0.57);
      }
    } else if (style === 14) {
      for (const side of [-1, 1]) {
        for (let i = 0; i < 6; i++) {
          const y = h + r * (1 - i / 6);
          b.box(0xa55639, side*i*w/12, y, front + 0.068, w/11, 0.521, 0.203);
          b.box(0xe1c7a2, side*i*w/12, y + 0.245, front + 0.068, w/10, 0.086, 0.242);
        }
      }
    } else if (style === 15) {
      for (let j = 0; j < 11; j++)
        b.box(j%2 ? 0x6e8b86 : 0x869c92, 0, 0.258+j*0.095, front+0.009, w, 0.101, 0.039, 0.11);
      b.pole(timber, 0, h+r+0.325, 0, 0.034, 1);
      b.box(accent, 0.19, h+r+0.69, 0, 0.442, 0.046, 0.046);
      b.triangle(accent, [0.31,h+r+0.83,0], [0.31,h+r+0.55,0], [0.58,h+r+0.69,0]);
    } else if (style === 16) {
      // Open log store tucked under a sloping catslide.
      b.box(palette[2], 0, 1.31, -front-0.34, w+0.24, 0.17, 1, -0.47);
      for (const side of [-1,1]) b.box(timber, side*w*0.465, 0.525, -front-0.69, 0.091, 1.12, 0.091);
      for (let i=0; i<6; i++)
        b.pole(lightWood, 0, 0.13+0.22*Math.floor(i/2), -front-0.214-0.203*(i%2), 0.122, w*0.87, 0.117, 8, 0, 0, PI/2);
    } else if (style === 17) {
      b.box(lightWood, 0, 1.421, front+0.286, w, 0.131, 0.709);
      for (const side of [-1,1]) b.box(timber, side*w*0.469, 1.177, front+0.559, 0.103, 2.39, 0.103);
      for (let i=-6; i<=6; i++) b.box(timber, i*w/13, 1.707, front+0.593, 0.057, 0.509, 0.063);
      b.box(timber, 0, 1.966, front+0.593, w, 0.086, 0.102);
      b.box(palette[0], 0, 2.305, front+0.367, w+0.17, 0.092, 0.88, 0.239);
    }
    if (style === 8) {
      for (const side of [-1, 1]) dormer(b, side * w * 0.239, h + 0.062, front + 0.14, plaster, palette, shutters);
    }
    if (style === 7) {
      windowPane(b, 0, h + 0.445, front + 0.075, 0.386, 0, shutters);
      b.beam(timber, [0, h + 0.88, front], [0, h + 0.88, front + 0.51], 0.062);
      b.pole(0x754730, 0, h + 0.815, front + 0.39, 0.104, 0.059, 0.104, 10, 0, 0, PI / 2);
    }
    if (style === 6) {
      b.box(timber, 0, 1.43, front + 0.16, 1.955, 0.133, 0.42);
      b.box(plaster, 0, 1.865, front + 0.175, 1.81, 0.813, 0.35);
      for (const x of [-0.6, 0, 0.6]) windowPane(b, x, 1.88, front + 0.35, 0.292, 0, shutters);
      b.box(palette[1], 0, 2.305, front + 0.228, 2.02, 0.12, 0.66, 0.305);
      for (const x of [-0.84, 0.84])
        b.beam(timber, [x, 1.09, front], [x, 1.418, front + 0.31], 0.099);
    }
    for (const sign of [-1, 1]) {
      const z = sign * (front + 0.003);
      const x = (sign * w) / 2;
      b.box(timber, 0, h, z + sign * jetty, w + 0.13, 0.13, 0.12);
      b.box(timber, x, h, 0, 0.13, 0.13, d + 0.09);
      for (const side of [-1, 1]) {
        b.box(timber, side * w * 0.49, h * 0.5, z, 0.134, h, 0.13);
        if (sign === 1 && !door) windowPane(b, side * w * 0.31, 0.85, z, 0.3, 0, shutters);
        if (sign === 1 && tall && style !== 6)
          windowPane(b, side * w * (cross ? 0.32 : 0.25), 1.92, z + jetty, 0.32, 0, shutters);
        if (tall) b.beam(timber, [x, 1.33, side * d * 0.45], [x, h, 0], 0.09);
        if (!plain) b.box(timber, door + side * 0.364, 0.59, z, 0.084, 1.18, 0.093);
      }
      if (!plain) b.box(timber, x, h / 2, 0, 0.1, h, 0.095);
      const panes = d > 2 || shop ? [-0.23, 0.23] : [s.id % 2 ? -0.19 : 0.19];
      for (const k of panes) windowPane(b, x, 0.82, k * d, 0.33, sign, shutters);
      if (tall) {
        b.box(timber, x, 1.34, 0, 0.15, 0.12, d + 0.1);
        b.box(timber, 0, 1.34, z, w, 0.1, 0.13);
      }
      if ((style === 3 || high) && !shop) {
        for (let j = 0; j < 32; j++) {
          b.box(
            j % 3 ? 0x9c907d : 0xc9bba3,
            x,
            0.29 + roll() * (h - 0.4),
            (roll() - 0.5) * (d - 0.35),
            0.03,
            0.06 + roll() * 0.06,
            0.13 + roll() * 0.18,
          );
        }
      }
    }
    if (door) {
      if (cross) {
        for (const k of [0.075, 0.325])
          windowPane(b, gardenSide * k * w, 0.83, front, 0.31, 0, shutters);
      } else windowPane(b, gardenSide * w * 0.207, 0.76, front, w * 0.205, 0, shutters);
    }
    // A rear door gives households direct access to the garden.
    if (house) {
      b.box(timber,0,0.483,-front-0.048,0.57,1.05,0.111);
      for(let j=-2;j<=2;j++) b.box(accent,j*0.094,0.476,-front-0.114,0.09,0.943,0.034);
      b.orb(0xd19d54,0.166,0.51,-front-0.138,0.035);
    }
    windowPane(b, -gardenSide * w * 0.241, 0.807, -front, 0.361, 0, shutters, -1);
    if (tall) windowPane(b, gardenSide * w * 0.21, 1.876, -front - jetty, 0.428, 0, shutters, -1);
    b.box(dark, door, 0.53, front + 0.03, 0.65, 1.12, 0.12);
    const panel = new Batch(b.mat);
    for (let i = -2; i <= 2; i++)
      panel.box(accent, 0.266 + i * 0.102, 0.515, 0, 0.096, 1, 0.042);
    for (const y of [0.19, 0.78]) panel.box(dark, 0.266, y, 0.031, 0.48, 0.043, 0.023);
    panel.orb(0xd0a452, 0.426, 0.5, 0.066, 0.04);
    const hinge = panel.mesh();
    hinge.position.set(door - 0.266, 0, front + 0.116);
    group.add(hinge);
    group.userData.entrance = { door, front, hinge };
    b.box(stone, door, 0.045, front + 0.19, 0.84, 0.166, 0.37);
    if (house?.improved & 1) {
      for (const side of [-1, 1]) {
        b.box(timber, door + side * 0.403, 0.573, front + 0.405, 0.079, 1.19, 0.079);
        b.box(
          palette[0],
          door + side * 0.25,
          1.304,
          front + 0.26,
          0.642,
          0.099,
          0.734,
          0,
          0,
          -side * 0.49,
        );
        b.beam(timber, [door, 1.42, front + 0.62], [door + side * 0.51, 1.14, front + 0.62], 0.07);
      }
    }
    if (house?.improved & 2) {
      // A low, separately roofed service wing against the back wall.
      const x = gardenSide * (w / 2 - 0.46);
      const depth = 1.57 - front;
      b.box(stone, x, 0.39, -front - depth / 2, 1.12, 1.31, depth + 0.04);
      b.box(palette[1], x, 1.074, -front - depth / 2, 1.35, 0.147, depth + 0.33, -0.34);
      for (let k = -3; k <= 3; k++) b.box(timber, x + k * 0.155, 0.473, -1.6, 0.08, 0.94, 0.045);
    }
    if (baker) {
      oven(b, -w * 0.5 - 0.23, d * 0.29);
      awning(b, 1.91, d * 0.5, 0xbd632f);
      b.box(lightWood, 0.64, 0.284, d * 0.5 + 0.36, 0.85, 0.54, 0.5);
      for (let j = 0; j < 6; j++)
        b.orb(
          0xe2a04f,
          0.367 + (j % 3) * 0.26,
          0.617,
          d * 0.5 + 0.24 + Math.floor(j / 3) * 0.21,
          0.137,
          0.091,
          0.086,
          true,
        );
    }
    if (s.type === 'Brewhouse') {
      awning(b, 2.31, front, 0x607143);
      for (let i = 0; i < 3; i++) barrel(b, -0.76 - 0.32 * i, 0, front + 0.36);
      barrel(b, -1.23, 0.53, front + 0.36);
      const x = 0.77, z = front + 0.45;
      b.pole(stone, x, 0.14, z, 0.39, 0.29, 0.43, 12);
      b.pole(0xbd6935, x, 0.42, z, 0.41, 0.36, 0.33, 14);
      b.pole(0xe7a057, x, 0.6, z, 0.436, 0.058, 0.435, 14);
      b.pole(0x854024, x, 0.635, z, 0.386, 0.015, 0.38, 14);
      b.beam(lightWood, [x, 0.54, z], [x - 0.39, 1.02, z + 0.24], 0.064);
      for (let i = -4; i <= 4; i++)
        b.orb(0xebc388, x + i * 0.06, 0.64, z + 0.12 * sin(i), 0.046);
    }
    if (s.type === 'Weaver') {
      awning(b, 2.23, d * 0.5, 0x476e83);
      for (let j = 0; j < 3; j++) {
        b.box(
          [0x913f41, 0xd8a449, 0x397a75][j],
          -0.9 + j * 0.24,
          0.835,
          d * 0.5 + 0.61,
          0.242,
          0.98 - j * 0.07,
          0.046,
        );
        b.box(0xf5d295, -0.9 + j * 0.24, 0.487 + j * 0.035, d * 0.5 + 0.638, 0.233, 0.05, 0.02);
      }
    }
    if (inn) {
      b.box(timber, 0, 1.42, d * 0.5 + 0.235, w, 0.157, 0.63);
      for (let j = -6; j <= 6; j++) b.box(0x75412d, j * 0.23, 1.684, d * 0.5 + 0.52, 0.063, 0.53, 0.069);
      b.box(timber, 0, 1.953, d * 0.5 + 0.52, w, 0.07, 0.107);
      barrel(b, -1.07, 0.025, d / 2 + 0.3);
      // Four stools and an oak table under the balcony.
      const table=Land.innTable;
      b.pole(timber,table.x,0.213,table.z,0.068,0.43);
      b.pole(lightWood,table.x,0.436,table.z,table.r,0.062,table.r,14);
      for (let i=0;i<4;i++) {
        const a=PI*0.5*i;
        const x=table.x+sin(a)*table.seat, z=table.z+cos(a)*table.seat;
        b.pole(timber,x,0.1,z,0.062,0.2);
        b.pole(lightWood,x,table.top-0.024,z,table.stool,0.048);
        b.pole(0x92532a,table.x+sin(a)*0.23,0.524,table.z+cos(a)*0.23,0.045,0.115);
      }
    }
    const cx = flue[0] * w,
      cz = flue[1] * d;
    const cy = h + r + (shop ? 0.23 : 0.16 + roll() * 0.37);
    const masonry = high && !shop ? 0x89847d : 0x95715c;
    b.box(masonry, cx, cy - 0.89, cz, 0.32, 1.79, 0.36);
    b.box(0x704835, cx, cy, cz, 0.4, 0.16, 0.44);
    b.box(dark, cx, cy + 0.086, cz, 0.215, 0.025, 0.22);
    const crown=house?.improved & 128;
    if (crown) {
      for(const sign of [-1,1]) {
        b.pole(0x9e4e34,cx+sign*0.123,cy+0.277,cz,0.118,0.427,0.082,8);
        b.pole(0xe4aa68,cx+sign*0.123,cy+0.45,cz,0.108,0.064,0.11,8);
        b.pole(dark,cx+sign*0.123,cy+0.494,cz,0.067,0.013);
      }
    } else if (style === 7 || style === 9) {
      for (const side of [-1, 1]) {
        b.pole(0xa15438, cx + side * 0.096, cy + 0.183, cz, 0.087, 0.26);
        b.pole(0x773f2d, cx + side * 0.096, cy + 0.323, cz, 0.104, 0.049);
        b.pole(dark, cx + side * 0.096, cy + 0.35, cz, 0.067, 0.008);
      }
    }
    if (shop) barrel(b, w * 0.5 + 0.25, 0, d * 0.34);
    if (inn) {
      b.box(timber, w * 0.4, 1.4, d * 0.5 + 0.33, 0.064, 0.074, 0.81);
      b.box(0x67432b, w * 0.4, 1.1, d * 0.5 + 0.64, 0.49, 0.36, 0.069);
      b.box(0xdfb960, w * 0.4, 1.1, d * 0.5 + 0.683, 0.19, 0.19, 0.03, 0, 0, PI / 4);
    }
    if (house) {
      // A centred door on a narrow cottage still needs a clear approach.
      const x = gardenSide * Math.max(w/2-0.32,0.77-Math.abs(door));
      garden(b, s, house, keeper, gardenSide, x, front + 0.369, accent);
      // Use the same side of the doorway for the flower bed, trellis and wing
      // in both the model and the pedestrian map.
      const edge=group.userData.gardenEdge=[Land.box(s,0.46,0.24,x,front+0.369)];
      if (house.improved & 2) {
        const depth=1.57-front;
        edge.push(Land.box(s,0.56,depth/2+0.04,gardenSide*(w/2-0.46),-front-depth/2));
      }
      if (house.improved & 1) for (const side of [-1,1])
        edge.push(Land.box(s,0.04,0.04,door+side*0.403,front+0.405));
      if (house.improved & 16) edge.push(Land.box(s,0.17,0.17,-gardenSide*(w/2-0.214),-front-0.211));
      cottageDetails(b,s,house,w,front,h,gardenSide,door,accent,wear);
      // The same patches spread over successive years. A new keeper
      // repaints shutters, but moss stays on the old side of the house.
      const moss = Land.random(s.id * 4189 + Math.floor(roll() * 9056));
      for (let j = 0; j < wear * [7,3,10][exposure]; j++) {
        const u = (moss() * (w - 0.25)) / 2 + 0.109;
        const y = 0.132 + moss() * 0.27;
        b.orb(j % 2 ? 0x6a703a : 0x717649, flueSide * u, y, front, 0.147, 0.08, 0.05);
        const pos = (moss() - 0.5) * (hipped ? 0.41 : 0.95);
        const side = flueSide * (0.16 + moss() * 0.77);
        const run = span / 2 + 0.22;
        const height = h + r * (1 - Math.abs(side)) + (hipped ? 0.117 : thatch ? 0.237 : 0.175);
        b.orb(
          j % 3 ? 0x74784c : 0x81805b,
          cross ? length * pos : side * run,
          height,
          cross ? -side * run : length * pos,
          0.133,
          0.065,
          0.131,
        );
      }
    }
    return [cx, cy + (crown ? 0.46 : style === 7 || style === 9 ? 0.29 : 0), cz];
  }
  function townHall(b,roll) {
    const lime=0xf0dfb7, green=0x315b54, brass=0xd5a657;
    b.box(stone,0,-0.06,0,3.67,0.54,2.5);
    b.box(stone,0,0.78,-0.24,3.46,1.22,1.77);
    b.box(lime,0,1.99,0,3.57,1.32,2.42);
    const slate=[0x434d59,0x626674,0x596677];
    hipRoof(b,3.58,2.43,2.66,1.14,slate,roll);
    for (const sign of [-1,1]) {
      const z=1.22*sign;
      for (const y of [1.36,2.57]) b.box(timber,0,y,z,3.7,0.138,0.123);
      for (const x of [-1.68,-0.58,0.58,1.68]) {
        b.box(timber,x,1.37,z,0.119,2.56,0.134);
        b.box(stone,x,0.24,z,0.25,0.43,0.202);
        for (const u of [-1,1]) if (Math.abs(x+u*0.35)<1.82)
          b.beam(timber,[x,0.96,z],[x+u*0.35,1.33,z],0.087);
      }
      for(const x of [-1.12,0,1.12]) windowPane(b,x,1.99,z,0.445,0,green,sign);
      for(const x of [-0.54,0.54]) windowPane(b,sign*1.79,2,x,0.394,sign,green);
      b.box(green,sign*1.13,0.76,0.687,0.78,0.65,0.08);
      for(const dx of [-0.16,0.12]) b.box(lime,sign*1.13+dx,0.76,0.74,0.212,0.38,0.032,0,0,dx*0.6);
    }
    b.box(timber,0,0.72,0.7,0.85,1.15,0.1);
    for(const sign of [-1,1]) b.box(green,0.19*sign,0.72,0.77,0.36,1.09,0.08);
    // The bell hangs in an open lantern above the hipped roof.
    b.box(timber,0,3.74,0,0.81,0.125,0.81);
    for(const x of [-0.318,0.318]) for(const z of [-0.318,0.318]) b.box(lightWood,x,4.06,z,0.085,0.68,0.085);
    b.pole(brass,0,4.12,0,0.232,0.36,0.127,10);
    b.pole(brass,0,3.94,0,0.266,0.066,0.24,10);
    b.orb(dark,0,3.89,0,0.07);
    b.pole(green,0,4.67,0,0.742,0.66,0.053,4,0,PI/4);
    b.orb(brass,0,5.04,0,0.083);
  }
  function schoolhouse(b,roll) {
    const lime=0xe8d4a9, blue=0x435961, brass=0xe2ab51;
    b.box(stone,0,0,0,3.1,0.56,2.06);
    b.box(lime,0,0.91,0,3,1.65,1.96);
    roof(b,3,1.96,1.73,0.93,[0x843e29,0xa15c40,0x9d4e36],roll);
    for (const sign of [-1,1]) {
      const z=0.98*sign;
      b.triangle(lime,[-1.5*sign,1.73,z],[1.5*sign,1.73,z],[0,2.66,z]);
      b.box(timber,0,1.73,z,3.1,0.115,0.13);
      for(const x of [-1.45,-0.5,0.5,1.45]) b.box(timber,x,0.9,z,0.094,1.78,0.105);
      for(const x of [-0.98,0.98]) windowPane(b,x,1.09,z,0.54,0,blue,sign);
      for(const x of [-0.21,0.21]) b.box(timber,x,2.82,sign*0.21,0.064,0.8,0.064);
      b.beam(timber,[sign*1.45,1.74,1.01],[0,2.64,1.01],0.09);
      b.box(lime,sign*0.11,2.03,1.06,0.21,0.21,0.045,0,-sign*0.35);
      b.box(blue,sign*0.11,2.03,1.02,0.23,0.25,0.046,0,-sign*0.35);
    }
    b.pole(blue,0,3.35,0,0.53,0.51,0.022,4,0,PI/4);
    b.pole(brass,0,2.99,0,0.17,0.28,0.055,12);
    b.orb(brass,0,2.83,0,0.047);
    b.box(blue,0,0.57,1,0.71,1.14,0.11);
    b.orb(brass,-0.22,0.53,1.08,0.05);
    // A low rail, a patch of worn turf and a game marked in chalk.
    for (const [a,c] of [[[1.54,0,0],[4.86,0,0]],[[4.86,0,0],[4.86,0,3.4]],[[4.86,0,3.4],[1.54,0,3.4]]])
      fence(b,a,c,0.41);
    b.pole(0xbba166,3.17,0.012,1.84,1.47,0.028,1.47,20);
    for (let i=0;i<5;i++) {
      const z=1.08+i*0.32, w=i%2 ? 0.62 : 0.31;
      for (const side of [-1,1]) {
        b.box(0xe4d7ab,3.17+side*w/2,0.035,z,0.024,0.012,0.34);
        b.box(0xe4d7ab,3.17,0.035,z+side*0.16,w,0.012,0.023);
      }
      if (i%2) b.box(0xe4d7ab,3.17,0.035,z,0.024,0.012,0.34);
    }
    // A hornbook with tally marks beside the teacher.
    b.box(lightWood,-0.73,0.54,1.21,0.68,0.52,0.07);
    b.box(0xf7e4bb,-0.73,0.54,1.25,0.58,0.42,0.02);
    for (let i=0;i<5;i++) b.box(timber,-0.93+i*0.1,0.54,1.27,0.024,0.23,0.02);
    for (const x of [-0.98,-0.48]) b.box(timber,x,0.15,1.21,0.05,0.4,0.05);
  }
  function mill(b, mat, { turn, reach, scale, height }, converted=false) {
    b.pole(stone, 0, 0.23, 0, 1.07, 1.25, 1.01, 12);
    b.pole(0xeee1c2, 0, height/2+0.335, 0, 1.03, height-0.23, 0.71, 12);
    b.pole(timber, 0, 1.2, 0, 1.05, 0.12, 1.05, 12);
    b.pole(timber, 0, height, 0, 0.82, 0.12, 0.82, 12);
    b.pole(0x563d30, 0, height+0.62, 0, 1.08, 1.16, 0.16, 12);
    b.pole(0x875738, 0, height+1.29, 0, 0.12, 0.29, 0.025, 8);
    b.box(timber, 0, 0.54, 1, 0.56, 1.13, 0.115);
    windowPane(b, 0.0, 2.23, 0.863, 0.32);
    for (const i of [-1, 1]) windowPane(b, i * 0.81, 2.6, 0, 0.32, i);
    if (converted) {
      b.box(timber,0,3.33,1.23,0.15,0.16,1.2);
      b.beam(lightWood,[0,2.75,0.78],[0,3.33,1.58],0.09);
      b.pole(timber,0,2.52,1.71,0.023,1.53);
      for (const [x,y,z] of [[0,1.54,1.71],[-0.83,0.22,0.97],[-1.13,0.21,0.56],[0.87,0.22,0.91]]) {
        b.orb(0xd9b77a,x,y,z,0.24,0.28,0.23,true);
        b.pole(0xeacf91,x,y+0.28,z,0.05,0.13,0.108);
        b.pole(0x935032,x,y,z,0.24,0.068,0.24,12);
      }
      return;
    }
    const mid = (reach+0.6)/2;
    b.pole(timber, mid*sin(turn), height, mid*cos(turn), 0.19, reach-0.6, 0.19, 10, PI/2, turn);
    const sails = new Batch(mat);
    for (let i = 0; i < 4; i++) {
      const a = (i * PI) / 2;
      function strip(c, x, y, z, w, h, d) {
        sails.box(c, x * cos(a) - y * sin(a), y * cos(a) + x * sin(a), z, w, h, d, 0, 0, a);
      }
      strip(timber, 0, 1.53, 0, 0.092, 3.1, 0.115);
      strip(0xf3e5bf, 0.266, 1.89, -0.021, 0.48, 2.22, 0.042);
      strip(lightWood, 0.52, 1.89, 0.002, 0.04, 2.3, 0.05);
      for (let j = 0; j <= 9; j++) strip(lightWood, 0.26, 0.79 + 0.244 * j, 0.022, 0.6, 0.033, 0.04);
    }
    sails.orb(dark, 0, 0, 0.04, 0.18, 0.18, 0.18, true);
    const mesh = sails.mesh();
    mesh.position.set(reach*sin(turn), height, reach*cos(turn));
    mesh.rotation.y = turn;
    mesh.scale.set(scale,scale,1);
    return mesh;
  }
  // Only the free corner moves. Read both fixed vertices from the mesh
  // so flags also work on the market stalls with translated geometry.
  function flutter(g,wind,time) {
    const flags=g.userData.flags;
    if (!flags) return;
    const {position,normal}=g.geometry.attributes;
    const gust=Math.min(1,Math.hypot(wind.x,wind.z));
    const a=new T.Vector3(), b=new T.Vector3(), tip=new T.Vector3(), n=new T.Vector3();
    for (const {start,hanging,phase,length} of flags) {
      a.fromBufferAttribute(position,start);
      b.fromBufferAttribute(position,start+1);
      const wave=0.13*sin(time*3.1+phase)+0.04*sin(time*6.4-phase);
      const drop=hanging?1.8:1.06-0.82*gust;
      tip.set(wind.x-wave*wind.z,-drop,wind.z+wave*wind.x);
      if (!hanging) tip.x+=0.21*(1-gust);
      tip.setLength(length).addScaledVector(a,0.5).addScaledVector(b,0.5);
      position.setXYZ(start+2,tip.x,tip.y,tip.z);
      position.setXYZ(start+5,tip.x,tip.y,tip.z);
      T.Triangle.getNormal(a,b,tip,n);
      for(let i=start;i<start+3;i++) {
        normal.setXYZ(i,n.x,n.y,n.z);
        normal.setXYZ(i+3,-n.x,-n.y,-n.z);
      }
    }
    position.needsUpdate=normal.needsUpdate=true;
  }
  function awningFlag(b, x, z, c) {
    b.pole(timber, x, 1.9, z, 0.023, 0.67);
    b.cloth(c, [x, 2.21, z], [x, 1.95, z], [x + 0.43, 2.03, z + 0.067]);
  }
  function paving(b,map) {
    // Stagger the courses and keep the surface flush for the dance and
    // trestle tables. Two triangles per flagstone keep the whole floor cheap.
    const roll=Land.random(map.seed+6301);
    const colours=[0xc2ac91,0xb8a184,0xcdb99e,0xb9a794,0xd2bfa1,0xa89c8e];
    b.box(0x928572,0,0,0.4,5.2,0.022,4.8);
    for (let row=0;row<16;row++) {
      let x=-2.6;
      const z=-2+row*0.3;
      for (let col=0;col<10;col++) {
        const edge=col===0 || col===9 || row===0 || row===15;
        const next=col===9 ? 2.6 : -2.6+0.52*(col+1)+(row%2 ? 0.14 : -0.14);
        const c=edge ? (col+row)%2 ? 0x8f644c : 0xb78360 : colours[Math.floor(roll()*colours.length)];
        const a=[x+0.01,0.02,z+0.01], d=[next-0.01,0.02,z+0.29];
        b.triangle(c,a,[x+0.01,0.02,z+0.29],d);
        b.triangle(c,a,d,[next-0.01,0.02,z+0.01]);
        x=next;
      }
    }
    // Inlaid eight-pointed star in the middle of the square.
    const point=(a,r)=>[sin(a)*r,0.033,cos(a)*r];
    for (let i=0;i<8;i++) {
      const a=i*PI/4, tip=point(a,i%2 ? 0.64 : 0.88);
      b.triangle(0x97533b,point(0,0),point(a-PI/8,0.32),tip);
      b.triangle(0xffdf9e,point(0,0),tip,point(a+PI/8,0.32));
    }
    for (const side of [-1,1]) {
      const x=side*2.54;
      b.pole(timber,x,1.13,2.76,0.04,2.26);
      b.orb(0xe0b258,x,2.29,2.76,0.078);
      b.cloth(side<0 ? 0x984337 : 0x426668,[x,2.2,2.76],[x,1.86,2.76],[x+0.56,2.04,2.82]);
      const stall=map.stalls[side<0 ? 1 : 0];
      b.box(0x88944e,stall.x,0,stall.z,2.43,0.036,1.45);
      for(let i=0;i<15;i++) {
        const dx=stall.x+side*(1.03+roll()*0.18), z=stall.z+roll()-0.5;
        b.orb(i%3 ? 0xffda74 : 0xffeee2,dx,0.052,z,0.041,0.033,0.04);
      }
    }
  }
  function market(well, map, roll, stock, group) {
    const parts=group.userData.stalls=[];
    const store=(b,x,z)=>{
      const mesh=b.mesh();
      mesh.geometry.translate(-x,0,-z);
      mesh.position.set(x,0,z);
      group.add(mesh);
      parts.push(mesh);
    };
    let b=new Batch(well.mat);
    // Market handcart with iron-rimmed spoked wheels.
    const { x:cx, z:cz, product } = map.stalls[2];
    b.box(lightWood, cx, 0.38, cz, 0.89, 0.105, 1.28);
    for (const sign of [-1, 1]) {
      b.box(timber, cx + 0.3 * sign, 0.324, cz + 0.49, 0.066, 0.093, 2.22);
      b.box(lightWood, cx + 0.41 * sign, 0.539, cz, 0.061, 0.23, 1.33);
      const x = cx + 0.521 * sign;
      for (let i = 0; i < 12; i++) {
        const a = (i * PI) / 6;
        b.box(dark, x, 0.348 + 0.325 * sin(a), cz + 0.325 * cos(a), 0.078, 0.052, 0.185, PI / 2 - a);
        if (i % 2 === 0)
          b.beam(lightWood, [x, 0.348, cz], [x, 0.348 + 0.325 * sin(a), cz + 0.325 * cos(a)], 0.035);
      }
      b.pole(timber, x, 0.348, cz, 0.068, 0.16, 0.068, 8, 0, 0, PI / 2);
    }
    // Merchants open out the tail of their cart into a little counter.
    const cloth = { bread:0xc15533, fish:0x477690, pottery:0x975232, wool:0x955267, herbs:0x5d803a }[product];
    b.box(cloth,cx,0.574,cz,1.54,0.074,1.05);
    for (const sign of [-1,1]) b.pole(timber,cx+sign*0.69,0.89,cz+0.36,0.043,1.52);
    b.beam(timber,[cx-0.71,1.59,cz+0.36],[cx+0.71,1.59,cz+0.36],0.059);
    if (product === 'wool' || product === 'herbs') {
      for (let i = -2; i <= 2; i++) {
        const x = cx+i*0.245;
        if (product === 'wool') {
          b.box([0xb35237,0x457482,0xe9c769][(i+3)%3],x,1.22,cz+0.362,0.238,0.78,0.052);
          b.orb(0xe9dfca,x,0.73,cz-0.21,0.135,0.118,0.185,true);
        } else {
          b.pole(lightWood,x,1.42,cz+0.36,0.017,0.34);
          for (let j=-1;j<=1;j++) b.orb(j===0 ? 0x957299 : 0x638353,x+0.061*j,1.16,cz+0.33,0.052,0.184,0.066);
          b.pole(0x9b4e36,x,0.743,cz,0.085,0.266,0.122);
          b.orb(0x6b9048,x,0.9,cz,0.145);
        }
      }
    } else {
      if (product !== 'pottery') b.box(cloth,cx,1.49,cz,1.67,0.08,1.31,-0.22);
      for (let i=0;i<10;i++) {
        const x=cx+(i%5-2)*0.286, z=cz+(i<5?-0.221:0.205);
        if (product === 'pottery') {
          const tint = [0xbd693e,0x6d8a88,0xcf9e62][i%3];
          b.orb(tint,x,0.748,z,0.126,0.156,0.126,true);
          b.pole(tint,x,0.902,z,0.061,0.118,0.094);
          b.pole(dark,x,0.966,z,0.068,0.01);
        } else if (product === 'fish') {
          b.orb(0x78a69b,x,0.656,z,0.079,0.056,0.163,true);
          b.triangle(0x618981,[x,0.66,z-0.108],[x+0.078,0.66,z-0.204],[x-0.078,0.66,z-0.204]);
          b.orb(dark,x,0.699,z+0.077,0.014);
        } else b.orb(0xe4a04f,x,0.684,z,0.119,0.089,0.182,true);
      }
    }
    store(b,cx,cz);
    b=well;
    if (map.square) paving(b,map);
    // A shingled well, two awnings and trays of produce around the green.
    for (let i = 0; i < 12; i++) {
      const a = (i * PI) / 6;
      b.box(stone, -2.96 + sin(a) * 0.45, 0.23, -1.55 + cos(a) * 0.45, 0.24, 0.46, 0.16, 0, a);
    }
    for (const x of [-3.48, -2.44]) b.box(timber, x, 0.86, -1.55, 0.09, 1.73, 0.1);
    for (const s of [-1, 1])
      b.box(0x87432c, -2.96 + s * 0.31, 1.65, -1.55, 0.84, 0.085, 1.24, 0, 0, -s * 0.56);
    b.pole(0x332e29, -2.96, 0.31, -1.55, 0.36, 0.026);
    const palette = [0xba522d, 0x486c59, 0x385878, 0x9d3b58, 0xd09432];
    const tone = Math.floor(roll() * palette.length);
    for (const [index, { x, z }] of map.stalls.slice(0,2).entries()) {
      b=new Batch(well.mat);
      const c = palette[(tone + 2 * index) % palette.length];
      const stripes = roll() < 0.58;
      if (roll() < 0.5) awningFlag(b, x, z, c);
      b.box(lightWood, x, 0.32, z, 1.66, 0.58, 0.68);
      for (const s of [-1, 1])
        for (const k of [-1, 1]) b.box(timber, x + s * 0.78, 0.82, z + k * 0.34, 0.061, 1.64, 0.061);
      for (let i = -3; i <= 3; i++) {
        const color = stripes && i % 2 ? 0xf9e4bb : c;
        for (const s of [-1, 1])
          b.box(color, x + i * 0.268, 1.61, z + s * 0.293, 0.269, 0.05, 0.69, s * 0.45);
        b.box(color, x + i * 0.268, 1.388, z + 0.61, 0.269, 0.18, 0.05);
        if (index === 0 && i%2 === 0 && Math.abs(i) < Math.ceil(stock[0]/3)) {
          b.pole(0xc69a69,x+i*0.196,0.739,z,0.182,0.255,0.15);
          b.orb(0xf6c75c,x+i*0.196,0.864,z,0.15,0.08,0.15);
        }
        for (let j = 0; index && j < 3 && Math.abs(i) < Math.ceil(stock[index] / 3); j++)
          b.orb(
            index ? [0xc55628, 0xe4ab31, 0x9da240][j] : [0xc5893c, 0xe7b863, 0xe0ae57][j],
            x + i * 0.196,
            0.662,
            z + 0.18 - j * 0.18,
            0.1,
            0.092,
            0.095,
          );
      }
      barrel(b, x + 0.99, 0, z);
      store(b,x,z);
    }
  }
  function ballotBox(mat) {
    const b=new Batch(mat);
    // One oak chest, with three slots approachable from either side.
    for(const x of [-0.78,0.78]) for(const z of [-0.16,0.16])
      b.box(timber,x,0.155,z,0.09,0.34,0.09);
    b.box(0x89512e,0,0.371,0,1.84,0.27,0.46);
    b.box(lightWood,0,0.518,0,1.91,0.056,0.51);
    for(const x of [-0.65,0,0.65]){
      b.box(0x372920,x,0.548,0,0.23,0.008,0.047);
      for(const z of [-0.238,0.238]){
        b.box(0x923839,x,0.357,z,0.29,0.25,0.024);
        b.box(0xf3c764,x,0.371,z,0.103,0.103,0.032,0,0,PI/4);
      }
    }
    for(const x of [-0.87,-0.32,0.32,0.87]) {
      b.box(0x484036,x,0.389,0,0.043,0.334,0.522);
      for(const z of [-0.265,0.265]) b.orb(0xe9ab53,x,0.446,z,0.021);
    }
    return b.mesh();
  }
  function maypole(mat) {
    const b=new Batch(mat), ribbons=[0xb54135,0xf4d081,0x357981,0xf8ead5,0xb66886,0x607f43];
    b.pole(timber,0,1.42,0,0.063,2.84,0.046);
    b.orb(0xf0c565,0,2.87,0,0.102);
    for (let i=0;i<24;i++) {
      const a=i*PI/12;
      b.orb(0x4f6f43,0.42*cos(a),2.61,0.42*sin(a),0.083);
      b.orb(ribbons[i%6],0.46*cos(a),2.65,0.46*sin(a),0.055);
    }
    for(let i=0;i<12;i++){
      const a=i*PI/6;
      const edge=(t,w)=>{
        const r=0.4+1.82*t, angle=a+0.46*t+w/r;
        return [r*cos(angle),2.62-t*0.87-0.21*sin(PI*t)+0.06*sin(8*t+a),r*sin(angle)];
      };
      b.beam(timber,[0,2.84,0],edge(0,0),0.02);
      for(let k=0;k<16;k++){
        const start=k/16,end=(k+1)/16;
        const l=edge(start,-0.043),r=edge(start,0.043);
        const m=edge(end,-0.043),n=edge(end,0.043);
        b.triangle(ribbons[i%6],l,r,m);
        b.triangle(ribbons[i%6],r,n,m);
      }
    }
    return b.mesh();
  }
  function weddingGreen(mat) {
    const group = new T.Group(), b = new Batch(mat);
    const flowers = [0xf0ce8a, 0xc65a63, 0xf2ebd4];
    for (const side of [-1,1]) {
      for (const z of [-2.38,2.38])
        b.pole(timber, side*2.65, 1.06, z, 0.048, 2.18);
      for (let i=0; i<16; i++) {
        const x = (i-8)*0.33, h = 1.78 + 0.32*(x/2.64)**2;
        const z = side*2.38;
        b.beam(timber, [x,h,z],[x+0.33,1.78+0.32*((x+0.33)/2.64)**2,z],0.017);
        b.cloth(flowers[i%3], [x,h,z], [x+0.286,1.78+0.32*((x+0.286)/2.64)**2,z], [x+0.143,h-0.274,z],true);
      }
    }
    {
      for (const side of [-1,1]) b.pole(timber, 0.75*side, 0.62, -0.31, 0.06, 1.29);
      for (let i=0; i<=24; i++) {
        const x = 0.75*cos(i*PI/24), y = 1.23+0.58*sin(i*PI/24);
        b.orb(0x476c32, x, y, -0.31, 0.108);
        b.orb(flowers[i%3], x, y, -0.213, 0.067);
      }
    }
    group.add(b.mesh());
    return group;
  }
  function feast(mat) {
    const b = new Batch(mat);
    b.box(lightWood, 0, 0.419, 0, 3.32, 0.058, 0.69);
    b.box(0x973933, 0, 0.451, 0, 3.33, 0.013, 0.238);
    for (const side of [-1, 1]) {
      for (const z of [-0.19, 0.19])
        b.box(timber, side * 1.09, 0.19, z, 0.095, 0.45, 0.086);
      for (let i = -2.5; i <= 2.5; i++) {
        b.pole(0xeadbbe, i * 0.55, 0.465, 0.216 * side, 0.106, 0.018);
        b.orb(i % 2 ? 0x9a4a26 : 0xc68436, i * 0.55, 0.495, 0.216 * side, 0.076, 0.048, 0.056);
        b.pole(0x965531, i * 0.55 + 0.17, 0.513, 0.2 * side, 0.045, 0.12);
      }
    }
    for (let i = -3; i <= 3; i++) {
      b.orb(i % 2 ? 0xbb342a : 0xe1a434, i * 0.156, 0.525, 0, 0.092);
      b.orb(0x63783d, i * 0.156 + 0.055, 0.594, 0, 0.051, 0.021, 0.024);
    }
    return b.mesh();
  }
  function graveyard(b, map, s, roll) {
    // Short sections follow the slope. Leave the north-west gate open.
    const height = (x, z) => map.level(x + s.x, z + s.z) - map.level(s.x, s.z);
    for (const side of [-1, 1])
      for (let i = 0; i < 10; i++)
        for (const east of [true, false]) {
          if (side < 0 && i < 2) continue;
          const t = (i - 4.5) * 0.46;
          const x = east ? side * 2.3 : t,
            z = east ? t : side * 2.12,
            y = height(x, z);
          b.box(0x958d78, x, y + 0.12, z, east ? 0.17 : 0.46, 0.46, east ? 0.46 : 0.17);
          b.box(0xbfb298, x, y + 0.37 + roll() * 0.035, z, east ? 0.22 : 0.45, 0.09, east ? 0.45 : 0.22);
          if (roll() < 0.45) b.orb(0x56723e, x, y + 0.32, z, 0.21, 0.24, 0.2);
        }
    for (const [x, z] of Land.churchyard.posts) {
      const y = height(x, z);
      b.box(stone, x, y + 0.41, z, 0.28, 0.9, 0.28);
      b.box(0xc7bb9f, x, y + 0.89, z, 0.37, 0.12, 0.37);
      b.orb(0xd6c8a9, x, y + 1.05, z, 0.14);
    }
    for (const [x,z] of Land.churchyard.trees) {
      const y = height(x, z);
      b.pole(timber, x, y + 0.52, z, 0.12, 1.17, 0.07);
      for (let j = 0; j < 5; j++)
        b.orb(
          j % 2 ? 0x274836 : 0x375737,
          x,
          y + 0.85 + j * 0.35,
          z,
          Land.churchyard.crown - 0.039 * j,
          0.9,
          Land.churchyard.crown - 0.039 * j,
          true,
        );
    }
  }
  function headstone(b, g, wear) {
    const fresh = [0xc7bdac, 0xe5d7b8, 0x96938c, 0x898e97, 0xb2977d][(g.last + g.trait) % 5];
    const c=new T.Color(fresh).lerp(new T.Color(0x767966),wear*0.085);
    const style = (g.id + 2 * g.trade + g.trait) % 5;
    const h = 0.54 + (g.age % 7) * 0.033;
    const flower = [0xe1a6be, 0xf9bb52, 0xc784bf, 0xf4f3e7][g.first % 4];
    b.box(stone, 0, 0.03, 0, 0.56, 0.22, 0.31);
    b.box(c, 0, (h + 0.12) / 2, 0, style === 1 ? 0.32 : 0.43, h - 0.12, 0.15);
    if (style === 0) b.pole(c, 0, h, 0, 0.215, 0.15, 0.215, 16, PI / 2);
    if (style === 1) {
      b.box(c, 0, h + 0.116, 0, 0.119, 0.431, 0.124);
      b.box(c, 0, h + 0.142, 0, 0.406, 0.115, 0.124);
    }
    if (style === 2) {
      for (const side of [-1, 1])
        b.box(c, side * 0.108, h + 0.067, 0, 0.29, 0.105, 0.209, 0, 0, -side * 0.58);
    }
    if (style === 3) {
      b.box(c, 0, h, 0, 0.525, 0.11, 0.211);
      b.orb(c, 0, h + 0.13, 0, 0.108, 0.108, 0.108, true);
    }
    if (style === 4) {
      b.box(c, 0, h - 0.035, 0, 0.49, 0.105, 0.217);
      b.box(c, 0, h + 0.071, 0, 0.333, 0.127, 0.151);
    }
    if (style % 2 === 0) {
      b.box(0x796c5b, 0, h - 0.08, 0.077, 0.021, 0.17, 0.01);
      b.box(0x796c5b, 0, h - 0.056, 0.077, 0.115, 0.021, 0.01);
    } else b.box(0x776860, 0, h - 0.08, 0.077, 0.085, 0.085, 0.011, 0, 0, PI / 4);
    for (let i = 0; i < 3; i++)
      b.box(0x908168, 0, 0.39 - i * 0.054, 0.077, i === 1 ? 0.16 : 0.25, 0.012, 0.01);
    // Lichen builds from the foot and edges without changing the plot.
    const rand=Land.random(g.id*7933);
    for(let i=0;i<wear*3;i++) {
      const x=(rand()-0.5)*(style===1?0.26:0.37);
      const y=0.14+rand()*(0.05+0.013*i);
      const moss=[0x677536,0x8e944b,0x57633e][i%3];
      b.orb(moss,x,y,0.076,0.024+rand()*0.04,0.016+rand()*0.019,0.012);
      b.orb(moss,x,0.14,0.1* Math.sign(x),0.055,0.025,0.044);
      if (i%3===0) b.orb(0x8b9574,x,h*0.72,-0.075,0.038,0.027,0.012);
    }
    const side = g.id % 2 ? 0.12 : -0.12;
    for (let i = 0; i < 4 + g.trait * 2; i++) {
      b.orb(0x5f7637, side + 0.105 * sin(i * 5), 0.14, 0.14 + 0.06 * cos(i * 5), 0.077);
      b.orb(i % 2 ? flower : 0xffefe3, side + 0.105 * sin(i * 5), 0.214, 0.14 + 0.06 * cos(i * 5), 0.032);
    }
  }
  function fishingBoat(mat) {
    const group = new T.Group(), hull = new Batch(mat), mesh = new Batch(mat);
    const oars = [];
    // Clinker planks rise and narrow towards both stems. The inside
    // frames and gunwales follow the same stations as the outer boards.
    const plank=(side,t,row)=>{
      const bow=Math.abs(t);
      return [side*(0.29+row*0.029)*(1-0.91*bow**2.3),
        0.042+0.061*row+0.123*bow**3,0.985*t];
    };
    for (const side of [-1,1]) {
      for (let n=-9;n<9;n++) {
        for (let row=0;row<5;row++) {
          const a=plank(side,n/9,row), b=plank(side,(n+1)/9,row);
          const c=plank(side,(n+1)/9,row+1), d=plank(side,n/9,row+1);
          const tint=[0x593426,0x875333,0xac7549,0x315553,0x427273][row];
          for (const [p,q,r] of [[a,b,c],[c,d,a]]) {
            hull.triangle(tint,p,q,r);
            hull.triangle(lightWood,r,q,p);
          }
          hull.beam(row===4?0xd1a76b:timber,d,c,row===4?0.031:0.009);
          if (n%3===0) hull.beam(timber,a,d,0.029);
        }
      }
      hull.beam(timber,[0,0.028,side*0.82],[0,0.54,side*1.018],0.063);
      hull.pole(0x453527,side*0.423,0.362,0.116,0.022,0.11);
      hull.box(lightWood,0,0.258,side*0.4,0.635,0.052,0.155);
      const oar = new Batch(mat);
      const handle=new T.Vector3(-side*0.313,0.192,0);
      oar.beam(lightWood,handle.toArray(),[side*0.638,-0.394,0],0.035);
      oar.box(timber,side*0.61,-0.376,0,0.32,0.035,0.14,0,0,-side*0.55);
      const blade = oar.mesh();
      blade.position.set(0.423*side,0.365,0.116);
      blade.userData.handle=handle;
      group.add(blade);
      oars.push(blade);
    }
    for (let j=-8;j<=8;j++)
      hull.box(j%2?0x936340:0xa5754a,0,0.104,j*0.1,0.665*(1-(j/9)**2),0.085,0.104);
    // Coil the painter at the bow. A willow creel holds the catch aft.
    for (let i=0;i<68;i++) {
      const coil=j=>[0.117*cos(j*0.47),0.294+j*0.0011,0.42+0.09*sin(j*0.47)];
      hull.beam(0xdec386,coil(i),coil(i+1),0.016);
    }
    hull.pole(timber,0,0.349,-0.41,0.095,0.134,0.142);
    for(let i=0;i<6;i++) hull.pole(0xbc8747,0,0.3+0.022*i,-0.41,0.118+0.006*i,0.014);
    for (let i=-1;i<=1;i++) {
      hull.orb(0xa8c5c1,i*0.062,0.423,-0.41,0.035,0.028,0.117,true);
      hull.beam(0x577c85,[i*0.062,0.413,-0.49],[i*0.075,0.482,-0.55],0.035);
    }
    for (let i=0;i<12;i++) {
      const line=(i,j)=>[j*0.104,0.419-0.395*j/8-0.082*sin(j*PI/8),
        (i/11-0.5)*(0.68+0.071*j)+0.031*sin(j*1.63)];
      for(let j=0;j<8;j++) {
        mesh.beam(0xdac99f,line(i,j),line(i,j+1),0.009);
        if (i<11) mesh.beam(0xb3976c,line(i,j),line(i+1,j+1),0.01);
      }
      mesh.orb(i%2?0xd48c45:0xf0d497,...line(i,8),0.038);
    }
    const net = mesh.mesh();
    net.position.x = 0.414;
    group.add(hull.mesh(),net);
    group.userData = {oars,net};
    return group;
  }
  function church(b, stage, roll) {
    const wall = stage ? 0xc8b99d : 0xe4cfaa, slate = [0x535764,0x696b73,0x606267];
    const w = stage ? 2.03 : 1.52, d = stage ? 3.217 : 1.87, h = stage ? 1.896 : 1.495;
    b.box(stone,0,0.021,0,w+0.16,0.56,d+0.12);
    b.box(wall,0,h/2,0,w,h,d);
    roof(b,w,d,h,1.04,slate,roll,!stage);
    for (const sign of [-1,1]) {
      b.triangle(wall,[-sign*w/2,h,sign*d/2],[sign*w/2,h,sign*d/2],[0,h+1.04,sign*d/2]);
      const x=sign*w/2;
      for (const z of stage ? [-1.11,0,1.11] : [-0.54,0.54]) {
        b.box(stone,x,0.73,z-0.31,0.25,1.55,0.148);
        b.box(0x445562,x,0.91,z,0.084,0.731,0.294);
        b.pole(0x445562,x,1.27,z,0.149,0.084,0.149,12,0,0,PI/2);
        b.box(0xd8bb71,x,1,z,0.096,0.763,0.026);
      }
    }
    const front=d/2;
    b.box(timber,0,0.51,front,0.719,1.055,0.094);
    b.pole(timber,0,1,front,0.362,0.104,0.362,16,PI/2);
    for (const j of [-1,1]) b.box(dark,0,0.632+j*0.259,front+0.057,0.647,0.071,0.03);
    if (stage===2) {
      b.box(stone,-0.96,1.696,-0.847,1.25,3.55,1.33);
      b.box(wall,-0.96,3.486,-0.847,1.371,0.226,1.419);
      for (const i of [-1,1]) for (const j of [-1,1])
        b.box(stone,-0.96+i*0.536,3.947,-0.847+j*0.54,0.182,0.9,0.189);
      b.pole(0xb49044,-0.96,3.86,-0.847,0.326,0.551,0.162,14);
      b.orb(dark,-0.96,3.59,-0.847,0.102);
      b.pole(slate[0],-0.96,5.066,-0.847,1.162,1.635,0.031,4,0,PI/4);
    }
    const x = stage===2 ? -0.96 : 0, y = stage===2 ? 6.081 : h+1.427, z = stage===2 ? -0.847 : front;
    b.box(timber,x,y,z,0.069,0.675,0.072);
    b.box(timber,x,y+0.079,z,0.395,0.068,0.072);
  }
  function landmark(b, s, roll) {
    if (s.label === 'The old oak') {
      b.pole(0x63432b,0,1.22,0,0.41,2.51,0.19,11);
      for (let i=0; i<14; i++) {
        const a=i*2.4, r=0.68+roll()*0.85, x=r*cos(a), z=r*sin(a), h=2.25+roll()*1.13;
        b.beam(timber,[0,1.24,0],[x,h,z],0.136);
        b.orb(i%2 ? 0x667b38 : 0x889453,x,h,z,0.98,0.87,1.05,true);
        b.beam(0x694a32,[0,0.38,0],[x*0.62,0,z*0.62],0.173);
      }
    } else if (s.label === 'Standing stones') {
      for (let i=0; i<7; i++) {
        const h=0.87+roll()*1.34;
        b.pole(0x858577,1.12*cos(i*0.897),h/2,0.84*sin(i*0.897),0.37,h,0.24,6,roll()*0.21,0,roll()*0.13);
      }
    } else if (s.label === 'The abbey ruins') {
      for (const sign of [-1,1]) {
        for (let i=0; i<6; i++) b.box(stone,sign*0.72,0.127+0.251*i,0,0.405,0.247,0.5);
        for (let i=0; i<11; i++) b.box(i%3 ? stone:0x778156,sign*(0.98+i%4*0.231),
          0.12+0.23*Math.floor(i/4),-0.234,0.249,0.229,0.41);
      }
      for (let i=0;i<=14;i++) b.box(stone,0.729*cos(i*PI/14),1.5+0.729*sin(i*PI/14),0,
        0.371,0.174,0.473,0,0,i*PI/14);
    } else {
      for (let i=0;i<16;i++) b.box(stone,0.67*sin(i*PI/8),0.28,0.67*cos(i*PI/8),0.28,0.61,0.19,0,i*PI/8);
      b.pole(0x508487,0,0.412,0,0.583,0.018);
      for (const sign of [-1,1]) {
        b.box(timber,0.63*sign,0.91,0,0.107,1.81,0.108);
        b.box(0x884932,0.45*sign,1.838,0,1.092,0.127,1.65,0,0,-0.481*sign);
      }
    }
    for (let i=0;i<25;i++) {
      const a=i*2.4, x=1.61*cos(a), z=1.07*sin(a);
      b.orb(0x6c8547,x,0.042,z,0.143,0.123,0.136);
      b.orb(i%2 ? 0xf3db7b : 0xe0c5da,x,0.16,z,0.043);
    }
  }
  function bench(mat) {
    const b=new Batch(mat), wood=0xb5743c, oak=0x72442b;
    for (const z of [-0.51,0.51]) {
      for (const x of [-0.129,0.129]) b.box(oak,x,0.108,z,0.072,0.47,0.074);
      b.box(oak,0.158,0.478,z,0.059,0.54,0.069);
      b.box(wood,0,0.299,z,0.39,0.055,0.071);
      b.box(0x5d4530,0.103,0.625,z,0.05,0.032,0.033);
    }
    for (const x of [-0.086,0.086]) b.box(wood,x,0.348,0,0.16,0.048,1.32);
    b.box(wood,0.123,0.625,0,0.044,0.165,1.33);
    b.box(oak,0,0.14,0,0.056,0.063,1.07);
    return b.mesh();
  }
  function picnic(mat) {
    const b=new Batch(mat);
    for (let i=-4;i<=4;i++) for (let j=-2;j<=2;j++)
      b.box((i+j)%2 ? 0xa1473d : 0xf1deb7,i*0.193,0.026,j*0.193,0.194,0.025,0.194);
    b.pole(0xad7239,0,0.151,0,0.133,0.231,0.184);
    for (let j=-1;j<=1;j++) b.orb(0xb94626,j*0.086,0.271,0.014,0.065);
    return b.mesh();
  }
  function horse(mat, coat = 0x975032) {
    const g = new T.Group(), body = new Batch(mat), head = new Batch(mat);
    body.orb(coat,0,0.593,0,0.219,0.234,0.516,true);
    body.orb(coat,0,0.571,-0.304,0.213,0.223,0.267,true);
    body.orb(0x692925,0,0.755,-0.062,0.235,0.085,0.221,true);
    body.orb(0x563226,0,0.789,-0.043,0.199,0.089,0.175,true);
    const mane=new Batch(mat);
    mane.beam(dark,[0,0,0],[0,-0.454,-0.196],0.071);
    mane.orb(dark,0,-0.37,-0.162,0.058,0.155,0.066,true);
    head.pole(coat,0,0.178,0.057,0.198,0.514,0.11,10,0.438);
    head.beam(dark,[0,0.014,-0.145],[0,0.461,0.085],0.081);
    head.orb(coat,0,0.396,0.215,0.134,0.148,0.163,true);
    head.orb(coat,0,0.317,0.354,0.098,0.105,0.171,true);
    head.orb(0x49332a,0,0.271,0.474,0.1,0.067,0.09,true);
    for (const side of [-1,1]) {
      body.beam(dark,[side*0.139,0.788,-0.018],[side*0.235,0.567,0.045],0.024);
      body.beam(0x54483a,[side*0.226,0.54,-0.011],[side*0.226,0.54,0.098],0.023);
      body.beam(dark,[side*0.132,0.895,0.608],[side*0.096,0.946,0.139],0.011);
      head.pole(coat,side*0.071,0.552,0.16,0.043,0.148,0.009);
      head.orb(dark,side*0.118,0.411,0.263,0.022);
      head.beam(dark,[side*0.116,0.456,0.19],[side*0.087,0.288,0.446],0.022);
    }
    const neck=head.mesh(), tail=mane.mesh();
    neck.position.set(0,0.622,0.293);
    tail.position.set(0,0.703,-0.46);
    Wildlife.hooves(g,body.mesh(),neck,tail,'horse',coat,dark);
    return g;
  }
  function stable(b, group, mat, roll) {
    for (const side of [-1,1]) {
      fence(b,[side*2,0,1.39],[side*2,0,-1.73],0.631);
      if (side>0) fence(b,[2,0,1.39],[0.62,0,1.39],0.631);
      b.box(timber,side*1.85,0.83,-0.324,0.135,1.78,0.135);
      b.box(lightWood,side*1.85,0.64,-1.06,0.11,1.28,1.51);
      b.box(timber,side*1.85,1.65,-1.05,0.14,0.158,1.62);
    }
    fence(b,[-2,0,-1.733],[2,0,-1.733]);
    for (let i=-9;i<=9;i++) b.box(i%3?0x8e5536:0x9a6746,i*0.196,0.849,-1.73,0.19,1.77,0.059);
    for (const x of [-0.59,0.59]) b.box(timber,x,0.823,-0.33,0.136,1.8,0.136);
    for (const side of [-1,1])
      b.box(0x625948,0,2.015,-1.04+side*0.511,4.17,0.116,1.34,side*0.61);
    for (let i=0;i<4;i++) b.pole(0xd0a65b,-1.14+0.23*(i%2),0.27+0.419*Math.floor(i/2),-1.31,0.235,0.46);
    b.pole(timber,-0.38,0.211,0.826,0.169,0.421);
    b.box(0x393a3c,-0.38,0.477,0.826,0.41,0.145,0.183);
    const bay = horse(mat, 0x663322);
    bay.position.set(0.51,0,0.603);
    bay.rotation.y = -0.13;
    group.add(bay);
    group.userData.bay = bay;
  }
  function rowHouse(b,s,group,mat,house,joined) {
    const color=tunics[(house.keeper||s.id)%tunics.length];
    b.box(stone,0,0,0,2.49,0.35,2.06);
    b.box(s.terrace===1?0xe1c7a5:0xbcc2a3,0,1.03,0,2.47,2.08,2);
    for (const side of [-1,1]) {
      b.box(0x82513f,0,2.45,side*0.61,2.497,0.19,1.55,0.57*side);
      for (let i=1;i<=6;i++) b.box(0x654031,0,2.9-i*0.126,side*i*0.201,2.497,0.048,0.074);
      b.triangle(stone,[side*1.231,2,-1],[side*1.231,2,1],[side*1.231,2.85,0]);
      b.box(timber,side*1.18,1.036,1.01,0.091,2.116,0.1);
      windowPane(b,side*0.68,1.64,1,0.44,0,color);
    }
    for (const y of [0.19,1.16,2.02]) b.box(timber,0,y,1,2.46,0.083,0.098);
    if (joined && s.terrace===1) {
      b.box(stone,1.25,1.19,0,0.144,2.58,2.16);
      b.box(stone,1.25,2.8,0,0.51,1.24,0.41);
      b.box(dark,1.25,3.4,0,0.58,0.14,0.47);
    }
    windowPane(b,0.66,0.68,1,0.42,0,color);
    b.box(dark,-0.36,0.52,1.012,0.63,1.04,0.088);
    const panel=new Batch(mat);
    panel.box(color,0.272,0.52,0,0.544,0.99,0.051);
    panel.orb(0xdfb745,0.46,0.52,0.04,0.043);
    const hinge=panel.mesh();
    hinge.position.set(-0.632,0,1.08);
    group.add(hinge);
    group.userData.entrance={door:-0.36,front:1,hinge};
  }
  // Batch completed parts, leaving only the latest lift free to settle.
  function raising(b,group,s,map,mat) {
    const {step,w,d,paddock}=group.userData.sitePlan;
    const lift=new Batch(mat);
    const part=n=>n===step ? lift : b;
    for (let j=0;j<10-step;j++)
      b.box(j%2?lightWood:timber,-w*0.66,0.096+Math.floor(j/2)*0.088,d+0.12+j%2*0.12,
        Math.min(0.91,w),0.084,0.104,0,j*0.014);
    if (paddock) {
      for(let i=0;i<=step;i++) {
        const side=i<5?-1:1, z=-d+(i%5)*d/2;
        const pos=Land.box(s,0,0,side*w,z);
        const y=map.ground(pos.x,pos.z)-map.ground(s.x,s.z);
        part(i).pole(timber,side*w,y+0.31,z,0.061,0.79);
        if (i%5) for(const h of [0.22,0.53]) part(i).box(lightWood,side*w,y+h,z-d/4,0.058,0.081,d/2);
      }
    } else {
      const tower=s.type==='Windmill', h=tower?3.4:s.terrace?2.57:s.type==='Town hall'?2.24:1.52;
      const rise=tower?0.72:1.02;
      for (let i=0;i<8;i++) for(const side of [-1,1])
        part(0).box(i%3?stone:0xb2a18f,(i-3.5)*w/4,0.072,side*d,w/4-0.012,0.26,0.23);
      for (const side of [-1,1]) {
        b.box(stone,side*w,0.07,0,0.21,0.26,2*d);
        if(step>=1) part(1).box(timber,0,0.23,side*d,w*2+0.18,0.11,0.13);
        if(step>=2) for (const u of [-w,-0.38,0.38,w])
          part(2).box(timber,u,h/2+0.092,side*d,0.11,h-0.14,0.13);
        if(step>=3) for(const j of [-1,1]) part(3).beam(lightWood,[w*j,h-0.63,side*d],
          [j*0.38,h,side*d],0.09);
        if(step>=4) {
          part(4).box(timber,0,h,side*d,2*w+0.21,0.12,0.13);
          part(4).box(timber,side*w,h,0,0.12,0.12,2*d);
        }
        if(step>=5) {
          part(5).box(0xdfc397,side*w,h/2,0,0.082,h,2*d);
          part(5).box(0xe3cdab,side*(w+0.38)/2,h/2,d,w-0.48,h,0.082);
        }
        if(step>=6) for(let j=-2;j<=2;j++) part(6).beam(lightWood,
          [0,h+rise,j*d/2],[side*(w+0.14),h-0.12,j*d/2],0.082);
        if(step>=8) for(let i=0;i<(step===9?8:4);i++) {
          const f=(i+0.5)/8;
          part(i<4?8:9).box(i%2?0xbe883f:0xc29247,side*w*f,h+rise*(1-f)+0.06,0,
            Math.hypot(w,rise)/8+0.03,0.09,2*d+0.16,0,0,-side*Math.atan2(rise,w));
        }
      }
      if(step>=7) part(7).box(timber,0,h+rise,0,0.15,0.14,2*d+0.33);
    }
    group.userData.lift=lift.mesh();
    group.add(group.userData.lift);
  }
  function site(s, mat, map, progress, house, wear, grave, keeper, stock, vacancy, joined) {
    const group = new T.Group(),
      b = new Batch(mat);
    const roll = Land.random(map.seed + s.id * 7887);
    if (progress != null) {
      group.userData.sitePlan=progress;
      raising(b,group,s,map,mat);
    } else if (s.terrace) rowHouse(b,s,group,mat,house,joined);
    else if (s.type === 'Windmill') {
      group.userData.sails = mill(b, mat, s.rotor);
      group.add(group.userData.sails);
    } else if (s.id === 0) market(b, map, roll, stock, group);
    else if (s.type === 'Church') church(b,wear,roll);
    else if (s.type === 'Schoolhouse') schoolhouse(b,roll);
    else if (s.type === 'Town hall') townHall(b,roll);
    else if (s.type === 'Granary') mill(b,mat,s.rotor,true);
    else if (s.type === 'Landmark') landmark(b,s,roll);
    else if (s.type === 'Stables') stable(b,group,mat,roll);
    else if (s.type === 'Pasture') {
      for (const sign of [-1, 1])
        fence(b, [sign * 0.64, 0, 0.68], [sign * 1.56, 0, 0.68]);
      b.box(timber, 0, 0.138, 0, 1.23, 0.284, 0.42);
      b.box(0x637f82, 0, 0.282, 0, 1.12, 0.012, 0.32);
      for (let i = 0; i < 3; i++)
        b.pole(0xd6ab49, 0.91 + (i % 2) * 0.46, 0.27 + (i === 2 ? 0.46 : 0), -0.04, 0.25, 0.45);
    }
    else if (s.type === 'Fishing pier') {
      const coast = map.kind === 2;
      const x = coast ? 0.47 : -0.69,
        z = coast ? 0.57 : 0.12;
      b.pole(lightWood, x, 0.147, z, 0.164, 0.31, 0.197, 12);
      b.pole(0x394746, x, 0.309, z, 0.176, 0.012, 0.176, 12);
      b.pole(timber, x, 0.23, z, 0.195, 0.034, 0.196, 12);
      for (let i = -1; i <= 1; i++) b.orb(0x91b6af, x + i * 0.065, 0.326, z, 0.048, 0.052, 0.144);
      b.box(lightWood, coast ? 0.42 : 0, -0.05, 0, coast ? 0.78 : 1.9, 0.106, coast ? 1.58 : 1.13);
    } else if (s.type === 'Quarry') quarry(b, roll);
    else if (s.type === 'Smithy') group.userData.chimney = forge(b, roll);
    else if (s.type === 'Graveyard') graveyard(b, map, s, roll);
    else if (grave) headstone(b, grave, wear);
    else group.userData.chimney = cottage(b, s, roll, house, map.kind, wear, keeper, group);
    if (house && progress==null) homestead(b,s,map,house,group);
    if (vacancy) {
      delete group.userData.chimney;
      const {front,door}=group.userData.entrance;
      if (vacancy==='Boarded up') {
        for (let i=0;i<3;i++) b.box(i===1?timber:lightWood,door,0.29+i*0.26,front+0.19,0.89,0.148,0.07,0,0,0.16-i*0.14);
        for (let i=0;i<9;i++) b.orb(0x637039,0.87,0.1+i*0.12,front+0.17,0.24,0.18,0.15);
      } else if (vacancy==='Grain store') {
        awning(b,2.26,front,0xa57338);
        for (let i=0;i<5;i++) b.orb(0xd2ac67,-0.71+i%3*0.41,0.27+Math.floor(i/3)*0.41,front+0.51,0.234,0.29,0.244);
        barrel(b,0.76,0,front+0.41);
      }
    }
    group.add(b.mesh());
    group.rotation.y = s.angle;
    group.userData.site = s.id;
    return group;
  }
  function look(p, role, season=0, mayor=false) {
    const roll = Land.random(Math.imul(p.id, 191311) + p.first * 475831);
    const height = 0.865 + roll() * 0.285,
      width = 0.755 + roll() * 0.327;
    const dress = Village.outfit(p,season);
    const fabric = new T.Color(dyes[dress.swatch]);
    if (dress.summer) fabric.lerp(new T.Color(0xf0dfb5),0.28);
    if (dress.coat) fabric.multiplyScalar(0.63);
    const robe = fabric.getHex(), trim = dyes[dress.lining];
    const hat = role === 'Baker' ? 'linen' : role === 'Smith' ? 'bare' :
      role === 'Forester' ? 'hood' : role === 'Farmer' && roll() < 0.4 ? 'straw' :
        ['cap', 'hood', 'bare', 'linen', 'bare', 'band', 'bonnet'][dress.headwear];
    const apron = role === 'Brewer' ? 0x8a582c : role === 'Baker' || role === 'Miller' ? 0xf1e0bf : role === 'Smith' ? 0x694433 : 0;
    const masculine = Village.masculine(p);
    const features=Land.random(Math.imul(35419,p.id+47));
    const beard = masculine && p.age >= 20 ? Math.floor(features()*5) : 0;
    const hairStyle=Math.floor(features()*6);
    // Keep the six original wardrobe rolls in saves. Give men a short
    // doublet, pleated wrap or belted tunic, including on ceremonial days.
    const cut=masculine ? (mayor ? 2 : dress.cut%3)
      : mayor ? 4 : p.age<18 ? dress.cut : [3,4,5,4,5,3][dress.cut];
    if (masculine) {
      dress.collar=Math.min(2,dress.collar);
      if (dress.sleeve===4) dress.sleeve=3;
    }
    return {
      ...dress, cut,
      height: height * (masculine ? 1.05 : 0.97),
      width,
      robe:mayor ? 0x982e40 : robe,
      trim:mayor ? 0xf1c166 : trim,
      hat:mayor ? 'bonnet' : hat,
      apron:mayor ? 0 : apron,
      ...(mayor ? {collar:1,sleeve:0,coat:false} : {}),
      beard, hairStyle,
      skirt:cut>=3,
      masculine,
    };
  }
  // Join elliptical cross-sections, gathering the cloth into folds at the hem.
  function cloth(batch, colour, sections, count = 16, arc = PI, neckline = null) {
    const rings = sections.map(([y, w, d, fold = 0, z = 0, dip = 0, x = 0]) =>
      Array.from({ length: count + 1 }, (_, j) => {
        const a = arc * (j * 2 / count - 1);
        const pleat = 1 + fold * (0.62 * cos(9 * a + y * 7) + 0.38 * cos(13 * a - y * 4));
        return [x + sin(a) * w * pleat, y - dip * sin(a) ** 2, cos(a) * d * pleat + z];
      }));
    // Re-sample each column of the bodice along its own profile. The braid
    // and facing share vertices with the garment even in a side view.
    if (neckline) {
      const profile = rings.splice(3);
      for (let j=0;j<=count;j++) {
        const u=Math.min(1,Math.abs(j*2/count-1)*3);
        const curve=neckline.cut===3 ? u : neckline.cut===4 ? u*u : u**6;
        const top=profile.length-1;
        const seam=2.05+(top-3.2)*curve;
        const inset=seam+0.31;
        const rows=[0,seam/3,2*seam/3,seam,inset,(2*inset+top)/3,(inset+2*top)/3,top];
        for (const [i,t] of rows.entries()) {
          const lo=Math.min(top-1,Math.floor(t));
          const a=profile[lo][j], b=profile[lo+1][j];
          (rings[i+3]??=[]).push(a.map((v,k)=>v+(b[k]-v)*(t-lo)));
        }
      }
    }
    // Share a normal across adjacent panels. Keep the colour edges crisp,
    // while the light travels continuously across a sleeve, cheek or calf.
    const normals = rings.map((row, i) => row.map((point, j) => {
      const prev = rings[Math.max(0, i - 1)][j], next = rings[Math.min(rings.length - 1, i + 1)][j];
      const l = row[j - 1] || (arc === PI ? row[count - 1] : point);
      const r = row[j + 1] || (arc === PI ? row[1] : point);
      const across = new T.Vector3(r[0] - l[0], r[1] - l[1], r[2] - l[2]);
      // A closed end has no tangent across the ring at its pole.
      if (across.lengthSq() === 0) return new T.Vector3(0, i ? 1 : -1, 0);
      const up = new T.Vector3(next[0] - prev[0], next[1] - prev[1], next[2] - prev[2]);
      return across.cross(up).normalize();
    }));
    const tint = new T.Color(colour);
    const vertex = (i, j) => {
      batch.vertices.push(...rings[i][j]);
      const n = normals[i][j];
      batch.normals.push(n.x, n.y, n.z);
      batch.colors.push(tint.r, tint.g, tint.b);
    };
    for (let i = 1; i < rings.length; i++) {
      if (neckline && i===7) tint.setHex(neckline.trim);
      if (neckline && i===8) tint.setHex(neckline.face);
      for (let j = 0; j < count; j++) {
        vertex(i - 1, j); vertex(i - 1, j + 1); vertex(i, j);
        vertex(i - 1, j + 1); vertex(i, j + 1); vertex(i, j);
      }
    }
    return rings;
  }
  const lifeStage = (p) => p.age >= 65 ? 4 : p.age >= 20 ? 3 : p.age >= 18 ? 2 : p.age >= 16 ? 1 : 0;
  function citizen(p, mat, role, wedding = false, season=0, mayor=false) {
    const clothes = look(p, role, season, mayor);
    if (wedding) Object.assign(clothes, {
      hat: 'wreath', apron: 0, collar: 1, sleeve: 0, trim: 0xd6ae55,
      robe: p.id < p.partner ? 0x963446 : 0xf2e4bb,
    });
    const { height, width, robe, trim, hat, apron, beard, skirt, masculine, cut, sleeve: sleeves, collar } = clothes;
    const g = new T.Group(),
      b = new Batch(mat),
      face = skin[p.first % 4];
    const color = p.age >= 65 ? 0xb6aca1 : hair[p.last % hair.length];
    const chest = new Batch(mat),
      lower = new Batch(mat);
    const proportions = Land.random(Math.imul(p.id + p.last, 7733919));
    const build = proportions();
    const grown=p.age>=18, fitted=grown && !masculine;
    // Tailor from the same measurements in every season. Frame, rib cage
    // and pelvis vary independently, so the shape persists through a coat.
    const shoulders=(fitted ? 0.072 : grown ? 0.099 : 0.086)+proportions()*0.019+build*0.011;
    const waist=(fitted ? 0.051 : grown ? 0.068 : 0.061)+build*0.029+proportions()*0.009;
    const hipWidth=(fitted ? 0.094 : 0.079)+proportions()*0.014+build*0.02;
    const belly=0.042+build*0.032;
    const fullness=fitted ? 0.014+0.025*proportions() : 0;
    const rib=0.056+build*0.016;
    const bust=shoulders*(fitted ? 1.04 : 0.91)+fullness*0.16;
    const chestline = [
      [0.018,waist-0.002,belly-0.003],
      [0.045,waist,belly,0.02,0.002],
      [0.077,waist+0.004,belly+0.002,0.039,0.003],
      [0.105,(waist+bust)*0.49,(belly+rib)/2,0.023,0.002],
      [0.13,bust*0.94,rib+fullness*0.33,0.015,0.004+fullness*0.44],
      [0.156,bust,rib+fullness*0.52,0.008,0.005+fullness*0.48],
      [0.181,shoulders*0.98,rib+fullness*0.32,0.012,fullness*0.35,0.006],
      [0.206,shoulders*0.98,rib*0.93,0.013,-0.004,0.015],
      [0.229,shoulders*0.81,0.047,0.013,-0.004,0.019],
      [0.244,0.029,0.032,0,0.002],
    ];
    const open = collar>=3 && !apron && !clothes.coat && (hat!=='hood' || clothes.summer);
    const bodice=cloth(chest, robe, chestline, 24, PI, open ? {cut:collar,trim,face} : null);
    const linen = 0xebdcbb, brass = 0xd7ad60;
    // Follow the woven surface for fastenings, including on a turned
    // torso. A fitted kirtle has crossed cords between the centre seams.
    const seamPoint=(i,j=12)=>{
      const [x,y,z]=bodice[i][j];
      return [x,y,z+0.003];
    };
    if (fitted && !apron && !clothes.coat && !mayor) {
      for (let i=1;i<4;i++) for(const side of [-1,1])
        chest.beam(linen,seamPoint(i,12-side),seamPoint(i+1,12+side),0.0035);
    }
    if (clothes.coat) {
      // Wool mantle with a fur edge, pinned collar and brass toggles.
      const wool=p.id%2 ? 0xd4bb97 : 0x826349;
      cloth(chest, robe, [[0.096,shoulders+0.038,0.108+fullness*0.53,0.086,0,0.034],
        [0.185,shoulders+0.036,0.096+fullness*0.63,0.04],[0.226,shoulders+0.022,0.079,0,0,0.023],
        [0.249,0.052,0.055]],24);
      cloth(chest, wool, [[0.212,shoulders+0.02,0.083,0.06,0,0.012],
        [0.241,0.09,0.066],[0.26,0.048,0.048]]);
      for (let i=0;i<3;i++) {
        const z=0.111-i*0.005+fullness*0.54;
        chest.beam(brass,[-0.02,0.12+i*0.035,z],[0.02,0.12+i*0.035,z],0.008);
      }
    } else if (mayor && !wedding) {
      const mantle=cloth(chest,0x66253a,[[0.135,shoulders+0.045,0.112,0.02],
        [0.213,shoulders+0.042,0.099],[0.235,shoulders+0.004,0.079],
        [0.247,0.048,0.054]],32);
      cloth(chest,trim,[[0.235,0.092,0.083],[0.249,0.05,0.056]]);
      // Follow the curve of the mantle even on very broad shoulders.
      let prev;
      for(let i=-5;i<=5;i++) {
        const a=mantle[0][16+i], b=mantle[1][16+i];
        const point=a.map((x,j)=>x+(b[j]-x)*(0.18+0.032*i*i));
        point[2]+=0.005;
        if (prev) chest.beam(brass,prev,point,0.006);
        chest.orb(brass,...point,0.01);
        prev=point;
      }
      chest.orb(brass,0,0.13,0.118,0.027,0.029,0.007);
      chest.orb(0x367177,0,0.13,0.126,0.011);
    } else if (collar === 1 || (hat === 'hood' && !clothes.summer)) {
      // A short, pleated shoulder cape, pinned on one side.
      cloth(chest, trim, [[0.157, shoulders + 0.028, 0.088+fullness, 0.068, 0, 0.025],
        [0.181, shoulders + 0.024, 0.086+fullness*0.71, 0.035, 0, 0.019],
        [0.224, shoulders + 0.013, 0.069, 0.015, 0, 0.021], [0.249, 0.039, 0.044]]);
      chest.orb(brass, 0.042, 0.183, 0.082+fullness*0.6, 0.012);
    } else if (!open) {
      cloth(chest, collar === 2 ? trim : linen, [
        [0.209, shoulders * 0.76, 0.067, 0.017, 0, -0.012], [0.237, 0.068, 0.054], [0.248, 0.037, 0.04],
      ]);
      if (collar===2 && !fitted && !apron)
        for (let i=3;i<=6;i++) chest.orb(brass,...seamPoint(i),0.006);
    }
    cloth(chest, face, [[0.218, 0.051, 0.038], [0.257, 0.033, 0.034, 0, 0.006],
      [0.305, 0.034, 0.034, 0, 0.014]]);
    // Even the winter wrap clears the knee (0.219). The other two
    // cuts fit straighter across the hips to leave the breeches visible.
    const hem = masculine ? [0.321,0.267,0.299][cut] - (clothes.coat ? 0.021 : 0)
      : (clothes.coat ? [0.226,0.198,0.176,0.145,0.097,0.064] : [0.321,0.286,0.216,0.186,0.114,0.067])[cut];
    const wrap=masculine && cut===1;
    const radius = masculine ? hipWidth+(wrap ? 0.023 : 0.016)
      : Math.max(hipWidth+0.004,[0.11,0.114,0.122,0.134,0.151,0.166][cut]);
    const depth = masculine ? 0.105 : Math.max(0.09,radius*0.74);
    const drape = [
      [hem, radius, depth, 0.109],
      [hem + 0.012, radius, depth, 0.103],
      [hem+(0.36-hem)*0.49,(radius+hipWidth)*0.515,(depth+0.091)*0.51,0.076],
      [0.352,hipWidth+0.007,0.089+build*0.011,0.047,-0.004],
      [0.382,hipWidth,0.08+build*0.012,0.025,-0.006],
      [0.413,waist*0.42+hipWidth*0.58,belly*0.55+0.043,0.022,-0.004],
      [0.448,waist+0.002,belly+0.003,0.031],
    ];
    if (wrap) {
      // Carry the folds through a second woven stripe near the selvedge.
      const band=drape[1].slice();
      band[0]=hem+0.02;
      const edge=band.slice();
      edge[0]+=0.006;
      drape.splice(2,0,band,edge);
      cloth(lower,robe,[band,edge].map(([y,w,d,f])=>[y,w+0.002,d+0.002,f]),32);
    }
    cloth(lower, cut === 3 || cut === 1 ? trim : robe, drape, 32);
    cloth(lower, cut === 3 ? robe : cut === 1 ? linen : trim, [
      [hem - 0.002, radius + 0.002, depth + 0.002, 0.109],
      [hem + 0.011, radius + 0.002, depth + 0.002, 0.103],
    ], 32);
    cloth(lower,timber,[[0.436,waist+0.016,belly+0.013],[0.449,waist+0.011,belly+0.012],
      [0.466,waist+0.01,belly+0.011]]);
    lower.box(0xcaa05e, 0, 0.453, belly + 0.013, 0.034, 0.022, 0.008);
    lower.box(timber, 0, 0.453, belly + 0.018, 0.024, 0.013, 0.005);
    if (apron) {
      const outer = ([y,w,d,f,z = 0]) => [y, w + 0.013, d + 0.015, f * 0.8, z + 0.003];
      cloth(chest, apron, chestline.slice(1, 7).map(outer), 14, 0.64);
      cloth(lower, apron, drape.map(outer), 16, 0.88);
      for (const side of [-1, 1])
        chest.beam(apron, [side * 0.061, 0.192, 0.062], [side * 0.062, 0.233, -0.01], 0.014);
    } else if (p.trait === 1) {
      const side=hipWidth*0.79;
      lower.beam(timber,[waist*0.76,0.459,belly*0.85],[side,0.413,0.058],0.018);
      lower.orb(0x734023,side,0.397,0.053,0.034,0.04,0.029,true);
      lower.orb(brass,side+0.01,0.409,0.079,0.006);
    }
    const style=clothes.hairStyle;
    if (style===1 || style===4) {
      // Long waves or a bob with a turned-in edge.
      for (const side of [-1,1]) {
        const length=style===1 ? 0.265 : 0.156;
        cloth(b,color,Array.from({length:11},(_,i)=>{
          const t=i/10,wave=sin(PI*t);
          const y=0.736-length*(1-t);
          return [y,0.013+0.027*wave+0.009*t,0.018+0.051*wave,0.072,
            -0.092+0.068*t+0.014*sin(9*t),0,side*(0.081+0.009*sin(y*38))];
        }),12);
      }
    } else if (style===2) {
      // Two strands wrap around each other and taper to a ribbon.
      for (let j=0;j<9;j++)
        b.orb(color,0.016*cos(j*2.7),0.626-j*0.03,-0.123,0.043-j*0.0025,0.035,0.031,true);
      b.pole(trim,0,0.396,-0.124,0.036,0.021);
    } else if (style===3) {
      for (let i=0;i<12;i++)
        b.orb(color,0.099*sin(i*0.52),0.728+0.009*sin(i*5),0.092*cos(i*0.52)-0.018,0.033,0.039,0.034,true);
    }
    const jaw=(masculine ? 0.063 : 0.049)+proportions()*0.026;
    const nose=0.017+proportions()*0.014;
    const brow=-0.02+proportions()*0.16;
    // Chin, jaw, cheekbones, temples and brow share a continuous surface.
    cloth(b, face, [
      [0.557, 0.021, 0.041, 0, 0.044], [0.58, jaw, 0.077, 0, 0.028],
      [0.619, jaw + 0.015, 0.092, 0, 0.021], [0.657, 0.099, 0.104, 0, 0.015],
      [0.688, 0.098, 0.102, 0, 0.014], [0.724, 0.097, 0.105, 0, 0.012],
      [0.772, 0.073, 0.062],
    ]);
    for (const side of [-1, 1]) {
      b.orb(face, side * 0.098, 0.648, 0, 0.021, 0.033, 0.018, true);
      b.box(color, side * 0.041, 0.696, 0.11, 0.037, 0.007, 0.009, 0, side * 0.26, -side * brow);
      if (collar === 3) b.orb(brass, side * 0.106, 0.611, 0.009, 0.01, 0.018, 0.009);
    }
    b.orb(color, 0, 0.73, -0.013, 0.115, 0.096, 0.124, true);
    const part = p.id % 2 ? 1 : -1;
    for (let i = 0; i < 7; i++) {
      const a = part * (i * 0.22 - 0.36);
      b.orb(color, 0.097 * sin(a), 0.752 - 0.012 * sin(i * 0.75),
        0.099 * cos(a), 0.033, 0.026 + 0.001 * i, 0.022, true);
    }
    b.orb(color, 0, 0.659, -0.065, 0.104, 0.117, 0.076);
    cloth(b,face,[[0.631,nose*0.6,0.013,0,0.114],[0.639,nose*0.75,nose,0,0.114],
      [0.65,nose*0.59,nose*0.9,0,0.116],[0.672,0.011,0.013,0,0.114],
      [0.695,0.012,0.009,0,0.109]],12);
    for (const side of [-1, 1]) {
      b.beam(0x8f4536,[0,0.611,0.114],[side*0.022,0.614,0.109],0.005);
      b.orb(0xf6e8c4, side * 0.041, 0.681, 0.117, 0.0033);
    }
    if (beard) {
      const length=(beard-2)*0.039;
      if (beard>1) cloth(b, color, [[0.545-length, 0.009, 0.009, 0, 0.064], [0.559-length, 0.05, 0.051, 0.11, 0.06],
        [0.576, 0.074, 0.079, 0.074, 0.046], [0.607, 0.083, 0.092, 0.057, 0.022]]);
      for (const side of [-1, 1]) b.orb(color, 0.027 * side, 0.628, 0.108, 0.034, 0.014, 0.013, true);
    }
    if (style === 5) b.orb(color, 0, 0.66, -0.14, 0.076, 0.096, 0.083, true);
    for (const s of [-1, 1]) b.orb(0x34281e, s * 0.043, 0.679, 0.109, 0.009, 0.012, 0.009);
    if (hat === 'wreath') {
      for (let i = 0; i < 18; i++) {
        const a = i * PI / 9;
        b.orb(i % 2 ? 0x4f722c : i % 3 ? linen : 0xb5313a, 0.121 * sin(a), 0.751, 0.124 * cos(a), 0.026);
      }
      for (const side of [-1, 1])
        b.beam(robe, [0, 0.743, -0.126], [0.047 * side, 0.422, -0.143], 0.034);
    } else if (hat === 'hood') {
      b.orb(trim, 0, 0.73, -0.034, 0.137, 0.146, 0.135, true);
      cloth(b, trim, [[0.461, 0.115, 0.095, 0.031, -0.048],
        [0.555, 0.104, 0.083, 0.016, -0.044], [0.667, 0.113, 0.083, 0, -0.053]]);
    } else if (hat === 'linen') {
      b.orb(0xf7e6c6, 0, 0.775, -0.02, 0.136, 0.093, 0.145, true);
      b.pole(0xe9d6b0, 0, 0.757, 0, 0.129, 0.04, 0.124, 12);
    } else if (hat === 'straw') {
      b.pole(0xbc8947, 0, 0.765, 0, 0.177, 0.036, 0.18, 12);
      b.pole(0xd0a356, 0, 0.804, 0, 0.117, 0.09, 0.085, 12);
    } else if (hat === 'bonnet') {
      b.orb(trim, -0.031, 0.791, -0.019, 0.164, 0.069, 0.149, true);
      b.pole(robe, 0, 0.755, 0, 0.126, 0.032, 0.131, 14);
      b.orb(brass, 0.099, 0.769, 0.087, 0.021);
    } else if (hat === 'band') {
      b.pole(trim, 0, 0.74, 0, 0.122, 0.037, 0.123, 15);
      b.orb(robe, -0.115, 0.744, 0.013, 0.035);
    } else if (hat === 'cap') b.pole(trim, 0, 0.785, -0.004, 0.126, 0.074, 0.062, 10);
    const spine = chest.mesh(),
      head = b.mesh();
    const garment = lower.mesh();
    const rest = garment.geometry.attributes.position.array.slice();
    // The belt and legs turn together. Bend the spine from the belt
    // itself so the shirt stays tucked in when a worker reaches forward.
    const pelvis=new T.Group(), neck=new T.Group();
    const belt=0.034;
    pelvis.position.y=0.412;
    garment.position.y=-0.412;
    g.add(pelvis);
    pelvis.add(spine,garment);
    spine.geometry.translate(0,-belt,0);
    spine.position.y=0.006+belt;
    head.geometry.translate(0, -0.56, 0);
    const headSize = p.age < 16 ? 0.773 : 0.554;
    head.scale.set(headSize*(0.92+proportions()*0.16)/Math.sqrt(width),
      headSize*(0.94+proportions()*0.12)/Math.sqrt(height),headSize);
    neck.position.set(0,0.234-belt,0.004);
    head.position.set(0,0.035,0.012);
    spine.add(neck);
    neck.add(head);
    const limbs = [];
    for (const side of [-1, 1]) {
      const sleeve = new Batch(mat),
        cuff = new Batch(mat),
        leg = new Batch(mat),
        boot = new Batch(mat);
      const fabric = sleeves === 1 ? linen : sleeves === 2 ? trim : robe;
      const hose = cut === 0 ? trim : cut === 2 ? 0x444c55 : 0x574537;
      if (masculine && !wrap) {
        const wool=[0x513c33,0x3d4950,0x464732,0x533239][p.id%4];
        // Gather the breeches above each knee. The cuffs and folds turn
        // with the thighs, independently of the tunic and the stockings.
        cloth(leg,wool,[
          [-0.183,0.037,0.042],[-0.161,0.041,0.046],
          [-0.145,0.047,0.052,0.047],[-0.119,0.046,0.051,0.034],
          [-0.073,0.044,0.048,0.025],[-0.032,0.03,0.031],
        ],16);
        cloth(leg,timber,[[-0.183,0.039,0.044],[-0.169,0.042,0.047]],16);
        leg.orb(brass,side*0.04,-0.175,0.007,0.005);
      }
      // Individual contours at the thigh, knee, calf and ankle. The joins
      // overlap inside the sleeve or boot so a bent limb has no open seam.
      // Taper the concealed section of the hose into the garment.
      // Full thigh volume above a long hem would pierce the moving folds.
      const covered=hem<0.216;
      cloth(leg, hose, [
        [-0.219, 0.015, 0.019], [-0.194, 0.036, 0.039, 0, 0.006],
        [-0.142,0.038,0.041],[-0.085,covered ? 0.022 : 0.041,covered ? 0.024 : 0.046],
        [-0.036,0.024,0.029],[0.002,0.02,0.026],
      ], 12);
      cloth(boot, hose, [
        [-0.175, 0.027, 0.03], [-0.119, 0.03, 0.035, 0, -0.002],
        [-0.065, 0.038, 0.044, 0, -0.011], [-0.016, 0.033, 0.04],
        [0.026, 0.031, 0.032],
      ], 12);
      const shoe = new Batch(mat);
      const shaft = cut === 0 ? -0.078 : -0.125;
      cloth(boot, timber, [
        [-0.185, 0.03, 0.033], [-0.163, 0.031, 0.035], [shaft, 0.036, 0.039, 0.032, -0.003],
      ], 12);
      cloth(shoe, timber, [
        [-0.044, 0.039, 0.068, 0, 0.028], [-0.03, 0.039, 0.071, 0, 0.029],
        [-0.016, 0.034, 0.056, 0, 0.017], [0.014, 0.032, 0.036], [0.03, 0.029, 0.034],
      ], 16);
      shoe.orb(dark, 0, -0.044, 0.029, 0.041, 0.008, 0.073, true);
      const puff = sleeves===1 || clothes.coat ? 0.043 : fitted ? 0.032 : 0.037;
      if (sleeves>=3) {
        cloth(sleeve,face,[[-0.175,0.023,0.024],[-0.141,0.026,0.027],[-0.071,0.034,0.032],
          [-0.022,0.035,0.036],[0.013,0.032,0.036],[0.031,0.013,0.016]]);
        const edge=sleeves===3 ? -0.084 : 0.004;
        cloth(sleeve,sleeves===3?linen:trim,[[edge,0.041,0.043,0.04],
          [edge+0.015,0.043,0.046],[0.026,0.034,0.036],[0.036,0.011,0.015]]);
      } else
      cloth(sleeve, fabric, [
        [-0.175, 0.023, 0.024], [-0.151, 0.03, 0.031], [-0.1, 0.035, 0.036],
        [-0.073, puff, puff, 0.07], [-0.026, puff * 1.04, puff, 0.032],
        [0.006, 0.037, 0.043, 0, 0, 0.004], [0.029, 0.027, 0.024], [0.035, 0.008, 0.008],
      ], 12);
      cloth(cuff, sleeves >= 2 ? face : fabric, [
        [-0.125, 0.019, 0.019], [-0.092, 0.022, 0.024],
        [-0.042, 0.029, 0.03], [0.011, 0.028, 0.029], [0.025, 0.024, 0.027],
      ], 12);
      if (sleeves<3) cuff.pole(trim, 0, sleeves === 2 ? -0.006 : -0.102, 0, sleeves === 2 ? 0.032 : 0.024, 0.016);
      const hand=new Batch(mat);
      cloth(hand,face,[[-0.042,0.012,0.021,0,0.005],[-0.022,0.016,0.025,0,0.004],
        [0,0.018,0.019],[0.009,0.015,0.016]],10);
      hand.orb(face,-side*0.012,-0.022,0.023,0.009,0.021,0.011,true);
      for(let k=0;k<4;k++) {
        const length=[0.016,0.02,0.018,0.014][k];
        hand.orb(face,-side*0.005,-0.033-length*0.55,0.021-k*0.011,0.009,length,0.007);
      }
      const wrist=hand.mesh(), clavicle=new T.Group();
      wrist.position.y=-0.119;
      clavicle.position.set(side*0.025,0.194-belt,-0.006);
      const hip = leg.mesh(),
        knee = boot.mesh(),
        shoulder = sleeve.mesh(),
        elbow = cuff.mesh();
      hip.scale.x=0.799+build*0.21;
      shoulder.scale.x=(fitted ? 0.81 : 0.89)+build*0.21;
      shoulder.scale.z=shoulder.userData.width=shoulder.scale.x;
      hip.position.set(side*hipWidth*0.46,0,0);
      knee.position.set(0,-0.193,0);
      shoulder.position.set(side*(shoulders-0.031),-0.019,0);
      elbow.position.set(0,-0.158,0);
      pelvis.add(hip);
      const ankle = shoe.mesh();
      ankle.position.set(0, -0.171, 0);
      knee.add(ankle);
      hip.add(knee);
      spine.add(clavicle);
      clavicle.add(shoulder);
      shoulder.add(elbow);
      elbow.add(wrist);
      limbs.push({side,hip,knee,ankle,clavicle,shoulder,elbow,wrist});
    }
    const tool = new Batch(mat);
    tool.beam(lightWood, [0, 0, -0.07], [0, -0.403, 0.14], 0.023);
    tool.box(0x4c5151, 0, -0.393, 0.151, 0.133, 0.04, 0.101, -0.3);
    const hoe = tool.mesh();
    const mallet = new Batch(mat);
    mallet.pole(lightWood, 0, 0, 0, 0.016, 0.29);
    mallet.box(0x66442d, 0, -0.123, 0, 0.16, 0.068, 0.068);
    const hammer = mallet.mesh();
    const seeds = new Batch(mat);
    for (let i = 0; i < 9; i++) seeds.orb(0xe6b952, 0.05*sin(i*7), 0.077*cos(i*4), 0.12*sin(i*2), 0.011);
    const scatter = seeds.mesh(false);
    g.add(scatter);
    const wicker = new Batch(mat);
    wicker.pole(0xbd823b, 0, -0.054, 0, 0.101, 0.115, 0.076);
    wicker.pole(0x805128, 0, 0, 0, 0.107, 0.016);
    for (const i of [-1, 0, 1]) wicker.orb(i ? 0xa92f26 : 0x84984a, i * 0.051, 0.024, 0, 0.043);
    const basket = wicker.mesh();
    basket.position.y=-0.043;
    limbs[0].wrist.add(basket);
    const cupBatch = new Batch(mat), loafBatch = new Batch(mat), blade = new Batch(mat);
    cupBatch.pole(0x975629, 0, 0, 0, 0.055, 0.117, 0.047);
    cupBatch.pole(0xf4ddb4, 0, 0.059, 0, 0.054, 0.011);
    cupBatch.pole(0x56402e, 0, -0.039, 0, 0.054, 0.013);
    loafBatch.orb(0xcb782d, 0, 0, 0, 0.066, 0.051, 0.109);
    loafBatch.orb(0xf2c980, 0, 0, 0.081, 0.051, 0.041, 0.04);
    blade.pole(lightWood, 0, -0.04, 0, 0.019, 0.177);
    for (let j = 0; j < 6; j++) {
      const arc = (i) => [0, -0.13 - 0.126 * sin(i * 0.47), 0.126 - 0.126 * cos(i * 0.47)];
      blade.beam(0xb4c0b9, arc(j), arc(j + 1), 0.028);
    }
    const cup = cupBatch.mesh(), loaf = loafBatch.mesh(), sickle = blade.mesh();
    for (const item of [hoe, cup, loaf, sickle, hammer]) {
      item.position.y=-0.041;
      limbs[1].wrist.add(item);
    }
    const slip=new Batch(mat);
    slip.box(0xffedc6,0,0,0,0.117,0.015,0.084);
    slip.orb(0x972b33,0.025,0.012,0,0.017,0.006,0.017);
    const paper=slip.mesh();
    paper.visible=false;
    g.add(paper);
    g.userData = {
      paper,mayor,pelvis,neck,
      height,
      width,
      limbs, garment, drapeRest: rest,
      head,
      spine,
      hoe, cup, loaf, sickle, basket, hammer, scatter,
      skirt,
      person: p.id,
      wedding,
      stage: lifeStage(p), season,
    };
    return g;
  }
  const babyHead=new T.SphereGeometry(1,28,20);
  function sleepingHead(b,face,locks,linen) {
    const w=0.069, h=0.074, d=0.067;
    b.shape(babyHead,face,0,0,0,w,h,d);
    // Feather a little warmth into each cheek, keeping one continuous skin.
    const blush=new T.Color(face).lerp(new T.Color(0xe57058),0.65);
    const tint=new T.Color();
    for(let i=0;i<b.vertices.length;i+=3) {
      const x=b.vertices[i], y=b.vertices[i+1], z=b.vertices[i+2];
      if(z<0) continue;
      const r=Math.hypot(Math.abs(x)-0.038,y+0.022);
      tint.setHex(face).lerp(blush,1-T.MathUtils.smoothstep(r,0.006,0.026)).toArray(b.colors,i);
    }
    // Follow the curve of the face all the way to the ends of the eyelids.
    function stroke(colour,radius,x,y,length,bend) {
      const line=[];
      for(let i=-3;i<=3;i++) {
        const u=x+length*i/3, v=y+bend*(i/3)**2;
        line.push(new T.Vector3(u,v,d*Math.sqrt(1-(u/w)**2-(v/h)**2)));
      }
      const tube=new T.TubeGeometry(new T.CatmullRomCurve3(line),6,radius,6);
      b.shape(tube,colour,0,0,0,1,1,1);
      for(const end of [line[0],line.at(-1)]) b.orb(colour,end.x,end.y,end.z,radius);
    }
    for(const side of [-1,1]) {
      b.orb(face,side*0.067,-0.013,0,0.011,0.016,0.009,true);
      b.orb(blush,side*0.069,-0.014,0.006,0.005,0.009,0.004,true);
      stroke(locks,0.00135,side*0.03,0.011,0.011,-0.003);
      stroke(dark,0.0023,side*0.027,-0.007,0.013,0.0048);
    }
    b.orb(face,0,-0.019,0.063,0.009,0.008,0.008,true);
    stroke(0x873c39,0.002,0,-0.036,0.009,0.0017);
    // A folded linen cap with a curl peeking out below the brim.
    cloth(b,linen,[
      [0.023,0.072,0.069],[0.038,0.068,0.067],
      [0.061,0.056,0.054,0.022,-0.005],[0.079,0.031,0.032,0.036,-0.018],
      [0.085,0,0,0,-0.021],
    ],24);
    cloth(b,0xfff4d6,[[0.023,0.061,0.059],[0.022,0.072,0.07],[0.026,0.075,0.072],
      [0.036,0.073,0.07],[0.039,0.066,0.065]],24);
    b.shape(round,locks,0.004,0.019,0.063,0.017,0.007,0.006,0,0,-0.45);
    b.shape(round,locks,-0.012,0.022,0.062,0.011,0.006,0.006,0,0,0.54);
  }
  function swaddle(p,material,crib=false) {
    const b=new Batch(material), linen=0xffebc3, wool=tunics[p.id%tunics.length];
    const face=skin[p.first%skin.length];
    sleepingHead(b,face,hair[p.last%hair.length],linen);
    const headEnd=b.vertices.length;
    // Model upright, with one fist tucked beside the cheek and the other
    // resting on the chest. The sleeves disappear into the top of the wrap.
    b.orb(linen,0,0.005,0.038,0.076,0.071,0.061,true);
    for(const side of [-1,1]) {
      const raised=side===(crib?-1:1);
      const x=side*(raised?0.059:0.021), y=raised?0.049:0.011, z=raised?0.102:0.109;
      b.orb(linen,side*0.062,0.004,0.05,0.029,0.046,0.04,true);
      b.shape(round,0xfff4d6,(side*0.076+x)/2,y*0.44,0.08,0.025,0.024,0.04,
        raised?-0.79:-0.24,-side*(raised?0.29:0.84));
      // Turn the wrists inwards. Show the backs of the hands with the
      // fingers folding down from the knuckles into the cheek and shirt.
      const turn=side*(raised?0.63:1.32), u=sin(turn), v=cos(turn);
      b.shape(round,0xeacb92,x+0.016*u,y-0.016*v,z-0.008,
        0.023,0.009,0.022,raised?0.72:0.32,0,turn);
      b.orb(face,x,y,z,0.017,0.016,0.014,true);
      for(let k=-1.5;k<=1.5;k++) {
        const across=k*0.0065, reach=0.014-0.0015*k*k;
        b.shape(round,face,x+across*v-reach*u,y+across*u+reach*v,z-0.002,
          0.0048,0.0065,0.011,0,0,turn);
      }
      b.shape(round,face,x+side*0.012*v-0.005*u,y+side*0.012*u+0.005*v,z+0.002,
        0.006,0.011,0.008,0,0,turn+side*0.37);
    }
    // A rounded foot, a little fullness at the knees and a turned-back hem.
    cloth(b,wool,[
      [-0.182,0,0,0,0.018],[-0.177,0.038,0.039,0.04,0.02],
      [-0.153,0.064,0.054,0.04,0.025],[-0.129,0.068,0.059,0.03,0.03],
      [-0.09,0.085,0.073,0.02,0.038],[-0.054,0.087,0.07,0.03,0.034],
      [-0.018,0.084,0.067,0.02,0.031,-0.017],[0.004,0.055,0.043,0,0.036],
    ],24);
    cloth(b,linen,[[-0.048,0.087,0.071,0.02,0.035,-0.013],
      [-0.043,0.092,0.074,0.02,0.035,-0.014],[-0.019,0.092,0.072,0.01,0.034,-0.017],
      [-0.013,0.085,0.066,0.01,0.033,-0.017]],24);
    cloth(b,wool,[[-0.037,0.094,0.075,0.02,0.035,-0.015],
      [-0.032,0.094,0.075,0.02,0.035,-0.016]],24);
    // A little embroidered flower over the knees.
    for(let k=0;k<6;k++) {
      const a=k*PI/3;
      b.shape(round,linen,0.011*sin(a),-0.09+0.011*cos(a),0.11,0.004,0.009,0.0035,0,0,-a);
    }
    b.orb(0xe8ac47,0,-0.09,0.112,0.005,0.005,0.003,true);
    // Lay the whole bundle along the cradle. Turn only the head, towards
    // the room in a crib or outwards when carried, keeping one draw call.
    const tilt=new T.Quaternion().setFromEuler(new T.Euler(0.21,crib?-0.38:0.46,0,'YXZ'));
    const v=new T.Vector3();
    for(const values of [b.vertices,b.normals]) {
      for(let i=0;i<values.length;i+=3) {
        v.fromArray(values,i);
        if(i<headEnd) {
          v.applyQuaternion(tilt);
          if(values===b.vertices) {v.y+=0.11;v.z+=0.066;}
        }
        values[i]=v.y;values[i+1]=v.z;values[i+2]=v.x;
      }
    }
    if(crib) {
      b.box(0xb27a44,0,-0.071,0,0.467,0.054,0.257);
      b.box(0xe7c998,0,-0.025,0,0.422,0.04,0.221);
      for(const side of [-1,1]) {
        b.box(lightWood,0,0.006,side*0.126,0.46,0.143,0.032);
        b.box(timber,side*0.23,-0.046,0,0.037,0.328,0.282);
        b.box(lightWood,side*0.23,-0.22,0,0.068,0.046,0.347);
      }
    }
    return b.mesh();
  }
  function care(g,p,amount,child,mat,clock) {
    const data=g.userData;
    if (amount && !data.bump) {
      const b=new Batch(mat);
      b.orb(look(p,'',data.season,data.mayor).robe,0,0,0,0.14,0.142,0.148);
      data.bump=b.mesh();
      data.pelvis.add(data.bump);
    }
    if(data.bump) {
      data.bump.visible=!!amount;
      data.bump.position.set(0,0.096,0.047+0.036*amount);
      data.bump.scale.set(0.68+0.32*amount,0.47+0.53*amount,0.16+0.84*amount);
    }
    if(child && data.bundle?.userData.id!==child.id) {
      if(data.bundle) {g.remove(data.bundle);data.bundle.geometry.dispose();}
      data.bundle=swaddle(child,mat);
      // The carried swaddle spans just under a third of the adult's height.
      data.bundle.scale.setScalar(0.67);
      data.bundle.rotation.z=0.24;
      data.bundle.userData.id=child.id;
      g.add(data.bundle);
    }
    if(data.bundle) data.bundle.visible=!!child;
    if(child) {
      const y=0.572+0.006*sin(clock*3.24);
      data.bundle.position.set(0,y,0.156);
      data.bundle.updateMatrix();
      // Support the neck and knees in the bundle's tilted frame.
      for(const {side,wrist} of data.limbs) {
        const palm=side>0 ? new T.Vector3(0.091,-0.004,0.046) : new T.Vector3(-0.093,-0.037,0.05);
        Trades.grip(g,side,palm.applyMatrix4(data.bundle.matrix));
        wrist.rotation.set(side<0?-0.23:0.08,side*1.5,0);
      }
    }
  }
  function animate(g, p, time, mode) {
    const { height, width, limbs, head, spine, pelvis, neck, hoe, rod, skirt } = g.userData;
    const { moving, casting, gathering, mourning, working, chatting } = mode;
    const { cup, loaf, sickle, thread, depth, fish } = g.userData;
    const { lift, meal, work, vote, oath } = mode;
    const paper=g.userData.paper;
    paper.visible=!!vote && vote.d>=-2.6 && vote.d<0.23;
    const seated = mode.seated || 0;
    const sitHeight=(mode.seatHeight??Land.innTable.top)+0.048*g.scale.y;
    g.position.y -= (0.412*g.scale.y-sitHeight)*seated;
    const dance = mode.dance!=null || (gathering && !mourning && !meal && !mode.vows);
    const cadence = (p.age >= 65 ? 7.4 : p.age < 16 ? 10.8 : 8.92) + 0.24 * (p.id % 5);
    // Footfalls follow distance travelled, including when yielding in a crowd.
    const travel=g.userData.walk?.travel;
    const phase = (moving && travel!=null ? travel * cadence/(1.42*height) : time * cadence) + p.id * 1.7,
      beat = mode.dance ?? (time * 5 + p.id);
    const figure=mode.figure;
    const sway = figure?.sway ?? sin(beat),
      stride = sin(phase),
      pull = (1 + sin(time * 3.2 + p.id)) * 0.5;
    const { hammer, scatter } = g.userData;
    const stroke = (1 + sin(time * 3.2 + p.id)) / 2;
    const bend = working
      ? [0.18, 0.29 + 0.59 * stroke, 0.77 + 0.29 * stroke, 0.32][work]
      : mourning
        ? 0.21 + 0.085 * sin(time * 2)
        : moving
          ? 0.077
          : p.age >= 65
            ? 0.105
            : 0.01;
    if (mode.running) g.position.y+=0.043*g.scale.y*stride**2;
    else if (moving) g.position.y -= stride * stride * (skirt ? 0.01 : 0.027) * g.scale.y;
    const relaxed = !(moving || seated || dance || working || mourning || casting || mode.vows || meal);
    const lean = relaxed ? (p.id % 2 ? 1 : -1) * (0.045 + 0.03 * sin(beat * 0.19)) : 0;
    // Weight passes over the planted leg as the free hip comes forward.
    // The ribs counter-rotate while the neck steadies the gaze.
    const walk=moving && !mode.mounted && !seated && !mode.boat && !working;
    const weight=walk ? cos(phase) : 0;
    pelvis.rotation.y=walk ? 0.091*stride : figure ? -0.18*figure.turn : 0;
    pelvis.rotation.z=walk ? 0.041*weight : relaxed && !mode.mounted ? -lean*0.33 : 0;
    pelvis.position.x=figure ? 0.023*sway : 0.011*weight;
    neck.rotation.x=walk ? 0.032*sin(2*phase-0.4) : chatting ? 0.05*sin(beat-0.38) : 0;
    neck.rotation.z=-pelvis.rotation.z;
    neck.rotation.y=chatting ? 0.11*cos(beat*0.45) : 0;
    spine.rotation.x = bend + 0.017 * sin(beat * 0.47);
    if (p.age >= 65) spine.rotation.x += 0.061;
    if (vote) spine.rotation.x+=vote.reach*0.63;
    // Some neighbours cheer with one or both hands raised. The others
    // clap in their own time. Fade in as the mayor comes forward.
    const applause=oath && !mode.winner ? Math.max(0,Math.min(1,
      (oath-0.025*(p.id%7))*7,(1-oath)*9)) : 0;
    const cheer=applause && (p.id%3===0 || (p.trait===0 && p.id%2===1));
    const clap=applause && !cheer;
    const rhythm=time*(12+0.87*(p.id%6))+p.id*2.4;
    if (oath) spine.rotation.x=mode.salute ? applause*0.53 : 0.025-0.065*applause;
    spine.scale.y = 1 + 0.011 * sin(time * 2.7 + p.id);
    spine.rotation.y = walk ? -stride * 0.204 : dance ? sway * 0.32 : working ? -0.28 * pull : 0;
    spine.rotation.z = dance ? 0.157 * sway : walk ? -0.087*weight : lean;
    head.rotation.x = mourning
      ? 0.38
      : working
        ? 0.15
        : chatting
          ? 0.129 * sin(beat)
          : casting
            ? 0.12
            : 0.032 * sway;
    if (applause) head.rotation.x-=applause*(cheer ? 0.14 : 0.045);
    head.rotation.z = -spine.rotation.z * 0.67;
    if (moving && mode.glance) neck.rotation.y+=mode.glance*(0.4+0.32*sin(time*1.7+p.id));
    head.rotation.y = moving ? -(spine.rotation.y+pelvis.rotation.y) * 0.75+0.108*sin(0.25*beat) : casting ? 0 : 0.24 * sin(0.37 * beat);
    g.userData.basket.visible = !!mode.basket;
    hoe.visible = work === 1;
    hammer.visible = work === 3;
    scatter.visible = work === 0 && cos(time * 3.2 + p.id) < 0;
    if (scatter.visible) scatter.position.set(-0.09 + 0.36 * stroke, 0.07 + 0.37 * stroke, 0.72 - 0.54 * stroke);
    sickle.visible = work === 2;
    cup.visible = meal === 'drinking';
    loaf.visible = meal === 'eating';
    if (mode.playing) g.position.y += 0.118*Math.max(0,Math.sin(phase));
    if (dance) g.position.y += (figure?.bounce ?? (0.064 * Math.abs(sway))) * g.scale.y;
    if (rod) {
      rod.visible = !!casting;
      rod.scale.set(1 / width, 1 / height, 1 / width);
      rod.rotation.x = -0.044 * pull - 0.089 * Math.pow(pull, 7) - 0.31 * lift;
      thread.rotation.x = -rod.rotation.x;
      thread.scale.y = (1.31 + depth) * (1 - lift) + 0.81 * lift;
      fish.visible = lift > 0;
      fish.position.copy(thread.position);
      fish.position.y -= thread.scale.y * cos(thread.rotation.x);
      fish.position.z -= thread.scale.y * sin(thread.rotation.x);
      fish.rotation.z = sin(time * 31) * 0.46;
      rod.position.set(0.14, 0.455, 0.223);
    }
    for (const { side, hip, knee, ankle, clavicle, shoulder, elbow, wrist } of limbs) {
      const swing = stride * side;
      const swingFoot = Math.max(0, -cos(phase) * side);
      const kneeLift = (skirt ? 0.48 : 0.84) * swingFoot ** 2;
      const shift = lean * side;
      hip.rotation.x = moving
        ? (skirt ? 0.238 : 0.42) * swing - 0.5 * kneeLift
        : dance
          ? 0.35 * side * sway
          : working
            ? -0.16 - 0.17 * pull + side * 0.12
            : -0.058 - shift * 1.68;
      hip.rotation.z = side * (dance ? 0.13 + 0.09 * sway : 0.032) + lean * 0.41;
      knee.rotation.x = moving
        ? 0.066 + kneeLift
        : dance
          ? 0.33 + 0.26 * sway * side
          : working
            ? 0.43 * pull
            : 0.085 + Math.max(0, shift * 2.93);
      clavicle.position.x=side*0.025;
      clavicle.position.z=-0.006;
      shoulder.scale.x=shoulder.scale.z=shoulder.userData.width;
      shoulder.rotation.y=elbow.rotation.y=0;
      shoulder.rotation.z = side * (dance ? 0.75 + 0.28 * sway : working ? 0.1 : 0.152 + 0.035 * sway) - lean;
      shoulder.rotation.x = moving
        ? -0.35 * sin(phase-0.15)*side + 0.092
        : dance
          ? -0.9 + 0.47 * side * sway
          : working
            ? -0.65 - 0.35 * pull
            : casting && side === 1
              ? -0.56 - 0.1 * pull
              : chatting
                ? -0.29 + 0.3 * side * sway
                : mourning
                  ? -0.32
                  : 0.057 + shift;
      elbow.rotation.x = moving
        ? -0.27 - 0.14 * cos(phase-0.32)*side
        : dance
          ? -0.84 + 0.36 * sway
          : working
            ? -0.53 + 0.33 * pull
            : casting && side === 1
              ? -0.87 - 0.08 * pull
              : chatting
                ? -0.91 + 0.27 * sway
                : mourning
                  ? -0.53
                  : -0.34 - shift - 0.09 * sway;
      elbow.rotation.z = relaxed || moving ? -0.058 * side : 0;
      if (mode.studying && side===1) {
        const gesture=p.age>=16 ? 0.7+0.17*sway : Math.max(0,sin(time*1.5+p.id*2.4))**7;
        shoulder.rotation.x=-0.21-2.34*gesture;
        elbow.rotation.x=-0.41-0.28*gesture;
      }
      if (vote && side===1) {
        shoulder.rotation.x=-0.4-1.52*vote.reach;
        shoulder.rotation.z=0.12;
        elbow.rotation.x=-0.56+0.44*vote.reach;
      }
      if (oath && mode.winner) {
        shoulder.rotation.z=side*0.26;
        shoulder.rotation.x=side===1 ? -1.72 : -0.08;
        elbow.rotation.x=-0.84;
      } else if (mode.salute) {
        shoulder.rotation.x=-applause*0.54;
      } else if (cheer && (p.id%4===0 || side===(p.id%2 ? 1 : -1))) {
        const wave=sin(rhythm*0.37+side*0.58);
        shoulder.rotation.z+=side*applause*(0.24+wave*0.16);
        shoulder.rotation.x-=applause*(2.26+0.24*wave);
        elbow.rotation.x-=applause*(0.47+0.13*wave);
      }
      if (figure) {
        const {style,accent,energy,lead}=figure;
        const lift=Math.max(0,side*sin(beat))*figure.lift;
        knee.rotation.x=0.09+lift;
        hip.rotation.x=-0.06-(style===1 ? 0.22 : 0.8)*lift;
        hip.rotation.z=side*0.105+figure.step;
        // Some spread both arms, others raise one hand, keep their hands
        // low or swing opposite the lifted knee. Ease back between accents.
        const high=style===2 && side===lead;
        const open=style===0 || style===3;
        shoulder.rotation.z=side*(0.19+energy*(open ? 0.79 : 0.17)+0.14*side*sway);
        shoulder.rotation.x=high ? -1.4-0.83*accent : -0.32+0.45*side*sway;
        elbow.rotation.x=style===4 ? -1.25+0.28*accent : high ? -0.47 : -0.64-0.41*accent;
        elbow.rotation.z=style===4 ? -0.48*side : 0;
      }
      if (mode.running) {
        spine.rotation.x=0.23;
        head.rotation.x=-0.14;
        hip.rotation.x+=0.24*swing-0.19*swingFoot;
        knee.rotation.x+=0.52*swingFoot;
        shoulder.rotation.x=-0.67*swing+0.22;
        elbow.rotation.x=-1.23+0.19*swing;
      }
      if (mode.playing) {
        shoulder.rotation.z=side*(0.83+0.26*stride);
        shoulder.rotation.x=-0.38+0.49*swing;
        knee.rotation.x+=0.42*Math.max(0,swing);
      }
      if (relaxed && !chatting && !mode.basket && side === (p.trait === 1 ? 1 : -1)) {
        shoulder.rotation.z += side * 0.088;
        elbow.rotation.x -= 0.27 + 0.22 * sin(beat * 0.34);
        elbow.rotation.z -= side * 0.146;
      }
      if (seated) {
        const bend=sin(PI*seated);
        spine.rotation.x=0.11*seated+0.44*bend;
        shoulder.rotation.x-=0.45*bend;
      }
      if (side===1 && (mode.reach || mode.pet)) {
        const extend=(mode.reach || mode.pet)*(0.58+0.42*pull);
        shoulder.rotation.x-=1.15*extend;
        elbow.rotation.x+=0.24*extend;
        spine.rotation.x+=0.19*extend;
        head.rotation.x+=0.17*extend;
      }
      if (seated) {
        // Match the step back to the folded legs. Keep feet below the
        // knees and soles near the ground as weight passes to the seat.
        const drop=(sitHeight/g.scale.y-0.052)*seated+0.36*(1-seated);
        const forward=(Land.innTable.seat-0.426)*seated/g.scale.z;
        const flex=Math.acos(Math.max(-1,Math.min(1,(drop*drop+forward*forward-0.06649)/0.066006)));
        hip.rotation.x=-Math.atan2(forward,drop)-Math.atan2(0.171*sin(flex),0.193+0.171*cos(flex));
        knee.rotation.x=flex;
      }
      ankle.rotation.x = -hip.rotation.x - knee.rotation.x + 0.31 * (moving ? swingFoot : 0);
      ankle.rotation.y = side * (moving ? 0.055 : 0.151);
      ankle.rotation.z = -hip.rotation.z;
      if (mode.boat) {
        const {board,net}=mode.boat;
        const step=sin(Math.PI*board);
        const row=sin(time*5), haul=sin(time*4.2+side*PI/2);
        const stroke=row*(1-net)+haul*net;
        hip.rotation.x-=step*(side===1 ? 1.03 : 0.23);
        knee.rotation.x+=step*(side===1 ? 1.1 : 0.57);
        shoulder.rotation.x=(-1.08+0.39*stroke)*board;
        shoulder.rotation.z=side*(step*0.87+0.13);
        elbow.rotation.x=-0.68+0.49*stroke;
        spine.rotation.x=0.14+0.26*row*(1-net)+net*0.19;
        spine.rotation.y=net*0.21*haul*side;
      }
      if (mode.picnic) {
        hip.rotation.x = -1.89;
        hip.rotation.z = 0.34*side;
        knee.rotation.x = 0.86;
        ankle.rotation.x = 0.45;
      }
      if (mode.mounted) {
        const {grip,plant,rise,cross,sit,swing,turn,side:offset,aft,lift}=mode.mount;
        spine.rotation.x=0.04+0.28*grip+0.37*rise-0.6*sit;
        spine.rotation.z=-0.27*rise*(1-sit);
        shoulder.rotation.x=-0.93*grip-0.51*plant+0.69*sit;
        elbow.rotation.x=-0.38-0.3*grip-0.26*rise+0.2*sit;
        if (side<0) {
          // Solve the two leg lengths to keep the supporting boot in
          // the near stirrup as the pelvis lifts and turns.
          const dx=-0.226-offset, dz=0.044-aft;
          const x=(dx*cos(turn)-dz*sin(turn))/g.scale.x-hip.position.x;
          const z=(dx*sin(turn)+dz*cos(turn))/g.scale.z;
          const y=(0.584-lift)/g.scale.y-pelvis.position.y;
          const l=0.193,r=0.171;
          const kneeAngle=Math.acos(Math.max(-1,Math.min(1,(x*x+y*y+z*z-l*l-r*r)/(2*l*r))));
          hip.rotation.order='ZXY';
          hip.rotation.z=Math.atan2(x,-y)*plant;
          hip.rotation.x=-(Math.atan2(z,Math.hypot(x,y))+Math.atan2(r*sin(kneeAngle),l+r*cos(kneeAngle)))*plant;
          knee.rotation.x=kneeAngle*plant;
        } else {
          hip.rotation.x=-0.56*plant+1.18*rise+0.75*swing-1.38*cross;
          hip.rotation.z=-0.18*rise+0.99*cross+0.47*swing;
          knee.rotation.x=0.91*plant-0.72*rise+0.88*cross;
        }
        ankle.rotation.x=-hip.rotation.x-knee.rotation.x;
        ankle.rotation.z=-hip.rotation.z;
      } else hip.rotation.order='XYZ';
      if (side === -1 && mode.basket) {
        shoulder.rotation.x = -0.48;
        elbow.rotation.x = -1.24;
        g.userData.basket.rotation.x = 1.72 - bend;
      }
      if (side === 1 && working) {
        if (work === 0) {
          spine.rotation.x *= 0.22;
          shoulder.rotation.z = 0.72 + 0.58 * sway;
          elbow.rotation.x = -0.46;
        }
        if (work === 2) shoulder.rotation.z = 0.13 + 0.46 * sway;
        hoe.rotation.x = -bend - shoulder.rotation.x - elbow.rotation.x;
        sickle.rotation.x = hoe.rotation.x - 0.64;
      }
      if (work === 3 && side === 1) {
        shoulder.rotation.x = -1.47 + 0.97 * stroke;
        elbow.rotation.x = -1.03 + 0.39 * stroke;
        hammer.rotation.x = -1.59 + 0.95 * stroke;
      }
      if (mode.vows && g.userData.wedding) {
        shoulder.rotation.x = -1.04;
        elbow.rotation.x = -0.89;
        head.rotation.x = 0.22 * pull;
      }
      if (side === 1 && meal) {
        const raise = Math.pow(pull, 1.6);
        shoulder.rotation.x = -0.62 - 0.52 * raise;
        shoulder.rotation.z = -0.28 * raise;
        elbow.rotation.x = -0.89 - 1.02 * raise;
        elbow.rotation.z = 0.68 * raise;
        cup.rotation.x = -shoulder.rotation.x - elbow.rotation.x - 0.7 * raise;
        head.rotation.x = -0.19 * raise;
      }
      const free=!(working || mode.mounted || casting || mode.boat || mode.trade ||
        vote || mode.vows || mode.basket && side<0 || meal && side>0);
      const liftArm=Math.max(0,-shoulder.rotation.x-0.6);
      clavicle.rotation.z=free ? side*(0.11*liftArm+0.024*sin(beat*0.42+side)) : 0;
      clavicle.rotation.y=free ? (walk ? -0.065*sin(phase-0.22) : -side*0.048*liftArm) : 0;
      wrist.rotation.x=!free ? 0 : walk ? 0.13*sin(phase-0.73)*side :
        dance ? 0.3*cos(beat-0.5)*side : chatting ? 0.26*sin(beat+side) : 0.055;
      wrist.rotation.z=free ? -side*(0.097+0.062*sin(beat*0.7)) : 0;
      if(mode.swim) {
        const a=mode.swim.age*4+side*PI/2;
        shoulder.rotation.x=-1.35+0.92*cos(a);
        shoulder.rotation.z=side*(0.82+0.43*sin(a));
        elbow.rotation.x=-0.77;
        hip.rotation.x=0.32*sin(a);
      } else if(mode.snow && side>0) {
        const f=mode.snow.phase;
        shoulder.rotation.x=f<0.84?-2.85*f/0.84:-2.85*Math.max(0,1-(f-0.84)/0.73);
        elbow.rotation.x=f<0.84?-1.23:-0.26;
      }
      wrist.rotation.y=free && chatting ? side*(0.61+0.29*sway) : 0;
    }
    if (clap) {
      // Target the palms together, not two independent arm swings. Keep
      // their contact point in front of the chest across different builds.
      const open=(1-cos(rhythm))*0.5;
      for (const {side,wrist} of limbs) {
        const target=new T.Vector3(side*(0.018+0.144*open),
          0.625+0.035*sin(rhythm*0.51),0.216-0.044*open);
        if (applause<1) target.lerp(g.worldToLocal(wrist.localToWorld(new T.Vector3(0,-0.03,0))),1-applause);
        Trades.grip(g,side,target);
      }
    }
    if (working) {
      // Keep the supporting boot on the soil throughout the crouch.
      const reach = Math.max(...limbs.map(({hip,knee}) =>
        0.193*cos(hip.rotation.x) + 0.171*cos(hip.rotation.x + knee.rotation.x) + 0.052));
      g.position.y = mode.soil + (reach - 0.412) * g.scale.y;
      if (work === 1) {
        // Aim the hoe from the actual grip to the ground, lifting on the backswing.
        const target = new T.Vector3(0.096, 0, 0.34 + 0.09 * cos(time * 3.2 + p.id));
        g.localToWorld(target);
        target.y = mode.soil + 0.02 + 0.22 * (1 - stroke);
        hoe.parent.worldToLocal(target).sub(hoe.position);
        const shaft = new T.Vector3(0, -0.393, 0.151);
        hoe.scale.setScalar(target.length() / shaft.length());
        hoe.quaternion.setFromUnitVectors(shaft.normalize(), target.normalize());
      }
    }
    Trades.animate(g,p,time,mode);
    if (paper.visible) {
      // Drive the slip from the palm, even on the way round the chest.
      // Once released it tips down through the assigned slot.
      const f=Math.min(1,Math.max(0,1+vote.d/0.82));
      const slot=g.worldToLocal(new T.Vector3(vote.x,g.position.y+0.595,0));
      const target=new T.Vector3(0.126,0.52,0.21).lerp(slot,f*f*(3-2*f));
      target.y+=0.08*sin(f*PI);
      Trades.grip(g,1,target);
      const hand=limbs.find(l=>l.side===1).wrist;
      const tip=g.worldToLocal(hand.localToWorld(new T.Vector3(0,-0.03,0)));
      paper.position.copy(tip).lerp(slot,Math.min(1,Math.max(0,vote.d/0.11)));
      paper.position.y-=Math.max(0,vote.d)*0.76/height;
      paper.rotation.x=f*PI/2;
    }
    // Let the woven panels follow the hips and knees, with a looser hem.
    // Rest coordinates keep motion reversible on pause and after a change of task.
    const { garment, drapeRest: rest } = g.userData;
    if (g.userData.lastPose===time && mode.moving===g.userData.lastMoving &&
        seated===g.userData.lastSeat && mode.mount?.rise===g.userData.lastRise) return;
    g.userData.lastSeat=seated;
    g.userData.lastRise=mode.mount?.rise;
    g.userData.lastPose = time;
    g.userData.lastMoving = moving;
    const clothPosition = garment.geometry.attributes.position;
    const motion = moving ? stride : dance ? sway : 0;
    const left = limbs[0].hip.rotation.x, right = limbs[1].hip.rotation.x;
    const mid = (left + right) * 0.5, spread = (right - left) * 0.5;
    const ease = sin(phase - 0.6) * (moving ? 0.012 : 0);
    for (let i = 0; i < rest.length; i += 3) {
      const x = rest[i], y = rest[i + 1], z = rest[i + 2];
      const drop = Math.max(0, 0.409 - y), distance = Math.min(0.195, drop);
      const turn = mid + spread * Math.max(-1, Math.min(1, x * 9));
      const aboveKnee = y + drop - distance;
      const flex = 1 - Math.min(1, drop * 4);
      const hemSway = drop * motion;
      let py=aboveKnee-distance*(cos(turn)-1)-(drop-distance)-z*sin(turn)*(1-flex);
      let pz=z-distance*sin(turn)+ease*drop+Math.abs(hemSway)*z*0.34;
      if (seated && drop>0) {
        // Fold the cloth over the lap and drape it in front of the seat.
        const lap=Math.min(1,drop/0.18);
        pz+=(0.22*lap/width + z*(1-0.68*lap)-pz)*seated;
        py+=(Math.max(0.371,0.406+0.41*z*lap)-Math.max(0,drop-0.18)-py)*seated;
      }
      clothPosition.setXYZ(i/3,x+hemSway*0.06,py,pz);
    }
    clothPosition.needsUpdate = true;
  }
  // Compute a shared point after both bodies have been posed, so
  // height, posture and the actual positions after steering all count.
  function joinHands(a,b,both,amount) {
    if (!a || !b || !a.visible || !b.visible || amount<=0) return;
    const order=(g,h)=>g.worldToLocal(h.getWorldPosition(new T.Vector3())).x>=0 ? 1 : -1;
    const left=both ? 1 : order(a,b), right=both ? -1 : order(b,a);
    function pair(sa,sb) {
      const arm=(g,side)=>g.userData.limbs.find(l=>l.side===side);
      const x=arm(a,sa), y=arm(b,sb);
      const from=x.shoulder.getWorldPosition(new T.Vector3());
      const to=y.shoulder.getWorldPosition(new T.Vector3());
      const length=from.distanceTo(to);
      const reach=0.36*(a.scale.x+b.scale.x);
      const blend=amount*Math.min(1,Math.max(0,(reach+0.08-length)/0.08));
      if (!blend) return;
      const contact=from.clone().lerp(to,a.scale.x/(a.scale.x+b.scale.x));
      contact.y-=Math.min(0.12,0.24*Math.sqrt(Math.max(0,reach*reach-length*length)));
      for (const [g,l] of [[a,x],[b,y]]) {
        // Let the collarbone follow a long reach a little, keeping the
        // forearm length fixed even for two narrow-shouldered dancers.
        const parent=l.clavicle.parent;
        const reachTo=parent.worldToLocal(contact.clone()).sub(parent.worldToLocal(l.shoulder.getWorldPosition(new T.Vector3())));
        reachTo.y=0;
        reachTo.setLength(blend*Math.min(0.055,Math.max(0,reachTo.length()-0.282)));
        l.clavicle.position.add(reachTo);
        const palm=l.wrist.localToWorld(new T.Vector3(0,-0.03,0));
        Trades.grip(g,l.side,g.worldToLocal(palm.lerp(contact,blend)));
      }
    }
    pair(left,right);
    if (both) pair(-left,-right);
  }
  return { swaddle, care, joinHands, flutter, Batch, fishingBoat, bench, picnic, horse, fence, feast, ballotBox, maypole, weddingGreen, site, citizen, animate, lifeStage, look, tunics, skin, hair };
})();
