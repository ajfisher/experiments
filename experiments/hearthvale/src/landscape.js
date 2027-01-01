const Landscape = (() => {
  const T = THREE,
    { Batch } = Models;
  const { sin, cos, hypot, abs, PI, min, max } = Math;
  function texture(size, paint) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    paint(canvas.getContext('2d'), size);
    const map = new T.CanvasTexture(canvas);
    map.wrapS = map.wrapT = T.RepeatWrapping;
    return map;
  }
  // Multi-scale grain in world coordinates ties together turf, plaster and wood.
  function materials() {
    const random = Land.random(479);
    const noise = texture(256, (ctx, n) => {
      const data = ctx.createImageData(n, n);
      for (let i = 0; i < data.data.length; i += 4) {
        const g = 100 + Math.floor(random() * 156);
        data.data.set([g, g, g, 255], i);
      }
      ctx.putImageData(data, 0, 0);
    });
    function rough() {
      const mat = new T.MeshLambertMaterial({ vertexColors: true });
      mat.onBeforeCompile = (shader) => {
        shader.uniforms.grain = { value: noise };
        shader.vertexShader =
          'varying vec3 grainCoord;\n' +
          shader.vertexShader.replace(
            '#include <begin_vertex>',
            '#include <begin_vertex>\ngrainCoord=position;',
          );
        shader.fragmentShader =
          'uniform sampler2D grain; varying vec3 grainCoord;\n' +
          shader.fragmentShader.replace(
            '#include <color_fragment>',
            `
          #include <color_fragment>
          vec2 st=grainCoord.xz + grainCoord.y*vec2(.53,.87);
          float g=texture2D(grain,st*.38).x*.7 + texture2D(grain,st*.083).x*.57 + texture2D(grain,st*.016).x*.6;
          float bloom=texture2D(grain,st*.007).x-.7;
          float pigment=texture2D(grain,st*.024+vec2(bloom*.016)).x-.7;
          diffuseColor.rgb *= g - .29 + pigment*.36;
          diffuseColor.rgb += bloom*vec3(.085,.032,-.052);
          diffuseColor.rgb = max(vec3(0.),diffuseColor.rgb);
        `,
          );
      };
      return mat;
    }
    const leafy = texture(128, (ctx, n) => {
      // Overlapping sprays of leaves form broken, light-catching silhouettes.
      ctx.fillStyle = 'white';
      for (let i = 0; i < 128; i++) {
        const a = random() * PI * 2,
          r = random() ** 0.72 * 53,
          x = n / 2 + cos(a) * r,
          y = n / 2 + sin(a) * r;
        for (let j = 0; j < 7; j++) {
          ctx.beginPath();
          ctx.ellipse(
            x + random() * 13 - 6,
            y + random() * 13 - 6,
            1.2 + random() * 1.5,
            1.8 + random() * 2.5,
            a + j,
            0,
            PI * 2,
          );
          ctx.fill();
        }
      }
    });
    const pine = texture(128, (ctx, n) => {
      for (let i = 0; i < 22; i++) {
        const y = i * 4.9;
        const width = 5 + y * 0.48;
        for (const s of [-1, 1]) {
          for (let j = 0; j < 15; j++) {
            const dx = width * random() * s;
            ctx.beginPath();
            ctx.moveTo(n / 2, y);
            ctx.lineTo(n / 2 + dx, y + random() * 14 + 7);
            ctx.lineTo(n / 2, y + 12);
            ctx.fillStyle = 'white';
            ctx.fill();
          }
        }
      }
    });
    const foliage = (map) => {
      const mat = new T.MeshLambertMaterial({
        map,
        vertexColors: true,
        alphaTest: 0.51,
        side: T.DoubleSide,
      });
      // A leaf cluster is lit as a canopy, including when the camera faces
      // the reverse of a card. Flipping normals would stripe every tree.
      mat.onBeforeCompile = (shader) => {
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <normal_fragment_begin>',
          T.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', ''),
        );
      };
      return mat;
    };
    const leaves = foliage(leafy),
      canopy = { value: new T.Vector2(1, 0) };
    const lighting = leaves.onBeforeCompile;
    leaves.onBeforeCompile = (shader) => {
      lighting(shader);
      shader.uniforms.canopy = canopy;
      shader.vertexShader =
        'attribute vec3 bud; attribute vec3 fall; uniform vec2 canopy;\n' +
        shader.vertexShader.replace(
          '#include <color_vertex>',
          '#include <color_vertex>\nvColor.rgb=mix(mix(vColor.rgb,bud,canopy.x),fall,canopy.y);',
        );
    };
    const growth = { value: 1 };
    const crop = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide });
    crop.onBeforeCompile = (shader) => {
      shader.uniforms.growth = growth;
      shader.vertexShader =
        'attribute float blade; uniform float growth;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\ntransformed.y-=blade*(1.0-growth);',
        );
    };
    // Fade only wood and foliage between the lens and its focal point.
    // View coordinates keep the opening centred even with an inspector
    // beside the scene. Dithering retains depth and the original shadows.
    const sight={value:0}, bark=rough(), needles=foliage(pine);
    for (const m of [bark,leaves,needles]) {
      const prepare=m.onBeforeCompile;
      m.customProgramCacheKey=()=> 'sight-'+m.id;
      m.onBeforeCompile=shader=>{
        prepare(shader);
        shader.uniforms.focusDepth=sight;
        shader.fragmentShader='uniform float focusDepth;\n'+shader.fragmentShader.replace(
          '#include <clipping_planes_fragment>',
          `#include <clipping_planes_fragment>
           float depth=vViewPosition.z;
           if (depth<focusDepth && focusDepth<19.0) {
             float r=length(vViewPosition.xy)/max(0.01,depth);
             float nearLens=1.0-smoothstep(.45,3.0,depth);
             float occlusion=(1.0-smoothstep(.23+nearLens*.42,.48+nearLens*.36,r))
               *smoothstep(0.0,.56,focusDepth-depth)*(1.0-smoothstep(12.,19.,focusDepth));
             float grainMask=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
             if (grainMask<occlusion) discard;
           }`);
      };
    }
    return {
      sight,bark,
      growth,
      crop,
      solid: rough(),
      wild: new T.MeshLambertMaterial({vertexColors:true,alphaHash:true}),
      ground: rough(),
      leaves,
      canopy,
      pine: needles,
      grass: new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }),
      faces: new T.MeshLambertMaterial({ vertexColors: true }),
    };
  }
  function distance(x, z, a, b) {
    const dx = b.x - a.x,
      dz = b.z - a.z;
    const t = min(1, max(0, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1)));
    return hypot(a.x + t * dx - x, a.z + t * dz - z);
  }
  function roadMap(map) {
    const lines = map.edges.map(([a,b,width],i)=>[map.points[a],map.points[b],width,i]);
    return (x,z,coverage) => {
      if (abs(x) > 35 || abs(z) > 32) return 9;
      let d = hypot(x, z) - 2.86;
      for (const [a,b,w,i] of lines) {
        if (
          x < min(a.x, b.x) - 2 ||
          x > max(a.x, b.x) + 2 ||
          z < min(a.z, b.z) - 2 ||
          z > max(a.z, b.z) + 2
        )
          continue;
        const edge=distance(x,z,a,b)-w;
        if (coverage && edge<0.53) coverage.push(i,edge);
        d=min(d,edge);
      }
      return d;
    };
  }
  function terrain(map, mat, road, rand) {
    // A road opens once. Retain only the vertices touched by each
    // segment so building a house never regenerates the terrain.
    const strokes=map.edges.map(()=>[]);
    const coverage=[];
    const coords = [];
    for (let i = -80; i <= 80; i++) if (abs(i) > 24) coords.push(i);
    for (let i = -144; i <= 144; i++) coords.push(i / 6);
    coords.sort((a, b) => a - b);
    const pos = [],
      colors = [],
      faces = [],
      n = coords.length;
    const high = map.kind === 1;
    const dirt = new T.Color(high ? 0x9e8d7a : 0xc09b6d),
      sand = new T.Color(high ? 0x888888 : 0xc5b68b),
      cliff = new T.Color(0x817d6a);
    const light = new T.Color(map.kind === 1 ? 0x889764 : map.kind === 2 ? 0xbeb76b : 0xabb956),
      shade = new T.Color(map.kind === 1 ? 0x37554e : 0x698a39);
    for (const [iz, z] of coords.entries())
      for (const [ix, x] of coords.entries()) {
        const i = iz * n + ix,
          y = map.level(x, z);
        pos.push(x, y, z);
        coverage.length=0;
        if(hypot(x,z)<42) road(x,z,coverage);
        const noise=0.08*sin(x*3+z*6)+rand()*0.18-0.1;
        const d=hypot(x,z)-2.86+noise;
        const h = map.river(x, z);
        const c = shade
          .clone()
          .lerp(
            light,
            0.48 +
              0.18 * sin(x * 1.34 + z * 0.84) +
              0.21 * cos(z * 0.85 - x * 0.66) +
              0.12 * sin(z * 4) * sin(x * 3),
          );
        if (y > 2) c.lerp(cliff, min(1, (y - 2) * 0.16));
        if (h < 1.4) c.lerp(sand, min(1, (1.4 - h) * 1.25));
        if (d < 0.32 && h > 0.43) c.lerp(dirt, min(1, (0.32 - d) * 2.15));
        if (abs(x) < 18 && abs(z) < 18) {
          // Soft contact shadows stay in the turf beneath walls and hedges.
          for (const s of map.sites) {
            if (
              s.id >= map.yard ||
              s.required ||
              !s.id ||
              s.type === 'Field' ||
              abs(x - s.x) > 2.6 ||
              abs(z - s.z) > 2.6
            )
              continue;
            const dx = x - s.x,
              dz = z - s.z;
            const u = abs(dx * cos(s.angle) - dz * sin(s.angle)),
              v = abs(dx * sin(s.angle) + dz * cos(s.angle));
            c.multiplyScalar(0.57 + 0.43 * min(1, max(0, u - 1.13, v - 1)));
          }
        }
        const tint=0.9 + rand()*0.2;
        c.multiplyScalar(tint);
        if(h>0.43) for (let j=0;j<coverage.length;j+=2) {
          const edge=coverage[j+1]+noise;
          if(edge>=0.32 || edge>=d) continue;
          const amount=min(1,(0.32-edge)*2.15);
          strokes[coverage[j]].push(i,amount,tint);
        }
        colors.push(c.r, c.g, c.b);
        if (ix && iz) faces.push(i - n - 1, i - 1, i, i, i - n, i - n - 1);
      }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
    geo.setIndex(faces);
    geo.computeVertexNormals();
    const ground = new T.Mesh(geo, mat.ground);
    ground.receiveShadow = true;
    const strength=new Float32Array(n*n);
    let previous='';
    ground.userData.extend=(v)=>{
      const key=v.built.length+'/'+v.project?.id;
      if(key===previous) return;
      previous=key;
      const active=Land.openRoads(map,v.project ? [...v.built,v.project.id] : v.built);
      const ink=geo.attributes.color;
      for(const [index,stroke] of strokes.entries()) {
        if (!active[index] || !stroke.length) continue;
        for(let j=0;j<stroke.length;j+=3) {
          const i=stroke[j], amount=stroke[j+1], tint=stroke[j+2];
          if (strength[i]>=amount) continue;
          const f=(amount-strength[i])/(1-strength[i]);
          ink.setXYZ(i,ink.getX(i)*(1-f)+dirt.r*tint*f,ink.getY(i)*(1-f)+dirt.g*tint*f,
            ink.getZ(i)*(1-f)+dirt.b*tint*f);
          strength[i]=amount;
        }
        stroke.length=0;
        ink.needsUpdate=true;
      }
    };
    // Sample the triangles the eye sees, including the coarser outer slopes.
    ground.userData.surface=(x,z)=>{
      const cell=u=>u<-24 ? Math.floor(u)+80 : u<24 ? 200+Math.floor(u*6) : 344+Math.floor(u-24);
      const i=cell(x), j=cell(z), k=j*n+i;
      const u=(x-coords[i])/(coords[i+1]-coords[i]), w=(z-coords[j])/(coords[j+1]-coords[j]);
      const y=index=>geo.attributes.position.getY(index);
      return y(k)*(1-max(u,w))+y(k+n+1)*min(u,w)+y(k+(u>w?1:n))*abs(u-w);
    };
    return ground;
  }
  function stream(map) {
    const water = new T.MeshPhongMaterial({
      color: map.kind === 1 ? 0x406786 : 0x398c89,
      shininess: 32,
      specular: 0x779e9a,
      vertexColors: true,
    });
    const timer = { value: 0 };
    water.onBeforeCompile = (shader) => {
      shader.uniforms.time = timer;
      shader.vertexShader =
        'varying vec3 waterPos;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\nwaterPos=position;',
        );
      shader.fragmentShader =
        'uniform float time; varying vec3 waterPos;\n' +
        shader.fragmentShader.replace(
          '#include <color_fragment>',
          `
        #include <color_fragment>
        vec2 p=waterPos.xz;
        float slow=sin(p.x*1.9+sin(p.y*1.42+time*.4)+cos(p.y*.9));
        float wave=sin(p.y*23.+time*2.+sin(p.x*4.+time)+.54*sin(p.x*9.+p.y*5.)+slow*3.);
        float ripple=sin(p.y*36.-time*1.3+sin(p.x*7.+p.y*2.)+sin(p.x*2.+p.y*7.+time));
        float glint=smoothstep(1.68,1.99,wave+ripple);
        diffuseColor.rgb+=vec3(.02,.045,.06)*slow+.016*wave+.013*ripple+glint*vec3(.37,.42,.36);
      `,
        );
    };
    const geo = new T.PlaneGeometry(156, 156, 320, 320);
    geo.rotateX(-PI / 2);
    const p = geo.attributes.position,
      colors = [];
    for (let i = 0; i < p.count; i++) {
      const d = -map.river(p.getX(i), p.getZ(i)),
        c = new T.Color(0xffffff).multiplyScalar(0.68 + 0.8 * Math.exp(-abs(d) * 0.88));
      colors.push(c.r, c.g, c.b);
    }
    geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
    const mesh = new T.Mesh(geo, water);
    mesh.receiveShadow = true;
    mesh.userData.time = timer;
    return mesh;
  }
  function bridge(map, b) {
    if (map.creek) {
      const mid = map.creek(0);
      for (let j = -10; j <= 10; j++) {
        const z = mid + j * 0.2,
          y = map.ground(0, z);
        b.box(j % 2 ? 0x8e623d : 0x72452a, 0, y - 0.077, z, 1.8, 0.155, 0.195);
        for (const x of [-0.83, 0.83]) {
          b.box(0x745138, x, y + 0.43, z, 0.079, 0.085, 0.206);
          if (j % 5 === 0) b.box(0x66432c, x, y - 0.24, z, 0.1, 1.55, 0.1);
        }
      }
    }
    const { bx, bz, end } = map.bridge;
    const middle = (bx + end) / 2;
    if (map.kind !== 2) {
      for (let i = -4; i <= 4; i++)
        b.box(i % 2 ? 0x9e7145 : 0x815439, middle + i * 0.216, 1.29, bz + 1.37, 0.21, 0.14, 1.12);
      for (const side of [-1, 1])
        b.box(0x63422a, middle + side * 0.86, 0.63, bz + 1.82, 0.124, 2.04, 0.126);
    }
    const n = Math.ceil((bx - end) / 0.25),
      length = (bx - end) / n;
    for (let i = 0; i < n; i++) {
      const x = end + (i + 0.5) * length;
      const y = map.ground(x, bz);
      b.box(
        i % 2 ? 0x916444 : 0x805636,
        x,
        y - 0.065,
        bz,
        length - 0.006,
        0.14,
        1.77,
        0,
        0,
        0.23 * cos((i / n) * PI),
      );
      for (const s of [-1, 1]) {
        if (map.kind !== 2 && s === 1 && Math.abs(x - middle) < 0.91) continue;
        const z = bz + s * 0.821;
        if (i % 4 === 0) b.box(0x64452d, x, y - 0.31, z, 0.115, 1.97, 0.115);
        b.box(0x60402c, x, y + 0.53, z, length + 0.04, 0.079, 0.085, 0, 0, 0.23 * cos((i / n) * PI));
        b.box(0x543825, x, y - 0.16, z, length + 0.04, 0.25, 0.16, 0, 0, 0.23 * cos((i / n) * PI));
      }
    }
  }
  function field(map, s, mat) {
    const rand = Land.random(map.seed + s.id),
      b = new Batch(mat.solid),
      stalks = new Batch(mat.crop),
      blades = [];
    const pos = (u, v, up = 0) => {
      const x = s.x + u * cos(s.angle) + v * sin(s.angle),
        z = s.z + v * cos(s.angle) - u * sin(s.angle);
      return [x, map.level(x, z) + up, z];
    };
    const golden = s.id % 3 !== 0;
    for (let i = 0; i < 15; i++) {
      const x = -2.55 + i * 0.36;
      for (let j = 0; j < 14; j++) {
        const z = -2.31 + j * 0.346;
        const a = pos(x - 0.185, z - 0.18, 0.024),
          c = pos(x + 0.185, z + 0.18, 0.024);
        const soil = golden ? 0x99703c : 0x765135;
        b.triangle(soil, a, pos(x - 0.185, z + 0.18, 0.024), c);
        b.triangle(soil, a, c, pos(x + 0.185, z - 0.18, 0.024));
        for (let k = 0; k < 10; k++) {
          const [px, y, pz] = pos(x + rand() * 0.21 - 0.1, z + rand() * 0.3 - 0.15);
          const h = (golden ? 0.41 : 0.25) * (0.73 + rand() * 0.5);
          const colour = golden
            ? rand() < 0.45
              ? 0xd7a139
              : 0xe9c565
            : rand() < 0.5
              ? 0x658338
              : 0x98af43;
          for (let d = 0; d < 2; d++) {
            const dx = rand() * 0.18 - 0.09,
              dz = rand() * 0.18 - 0.09;
            blades.push(0, 0, h);
            stalks.triangle(
              colour,
              [px + dx, y, pz + dz],
              [px - dx, y, pz - dz],
              [px + 0.062, y + h, pz + 0.05],
              new T.Vector3(0, 1, 0),
            );
          }
        }
      }
    }
    for (const rail of map.rails) if (rail.id===s.id)
      Models.fence(b,...rail.ends.map(([x,z])=>pos(x,z)));
    const group = new T.Group();
    group.userData.site = s.id;
    const crop = stalks.mesh(false);
    crop.geometry.setAttribute('blade', new T.Float32BufferAttribute(blades, 1));
    group.add(b.mesh(), crop);
    return group;
  }
  // Foliage cards with upward-biased normals surround real trunks and branches.
  function forest(map, mat, road, b, rand, trunks, paths) {
    const wood = new Batch(mat.bark);
    const broad = new Batch(mat.leaves),
      pines = new Batch(mat.pine),
      grass = new Batch(mat.grass);
    broad.uv = [];
    pines.uv = [];
    function spray(batch, c, x, y, z, r, h, a) {
      const dx = r * cos(a),
        dz = r * sin(a);
      const skew = batch === broad ? 0.39 * Math.cos(a * 27) * r : 0;
      const p = [x - dx - skew, y - h, z - dz],
        q = [x + dx - skew, y - h, z + dz],
        s = [x + dx + skew, y + h, z + dz],
        t = [x - dx + skew, y + h, z - dz];
      const normal = new T.Vector3(sin(a) * 0.51, 0.86, -cos(a) * 0.51);
      batch.triangle(c, p, q, t, normal);
      batch.triangle(c, q, s, t, normal);
      batch.uv.push(0, 0, 1, 0, 0, 1, 1, 0, 1, 1, 0, 1);
    }
    const treeColours = [0x6b8c35, 0x789630, 0x879e3c, 0x53803b, 0x667e2b, 0x95a338, 0x738e43];
    const bud = [],
      fall = [];
    function crown(x, y, z, r, c, layers, aspect = 0.85, blossom = false, autumn = 0xb78033) {
      for (let i = 0; i < layers; i++) {
        const a = i * 2.4,
          l = 0.5 * r * rand();
        const value = 0.71 + rand() * 0.55;
        const color = new T.Color(c).multiplyScalar(value);
        const spring = new T.Color(
          blossom && i % 3 !== 0 ? (i % 2 ? 0xffe3dc : 0xe7b5ac) : c,
        ).multiplyScalar(value);
        const gold = new T.Color(autumn).multiplyScalar(value);
        for (let j = 0; j < 6; j++) {
          bud.push(spring.r, spring.g, spring.b);
          fall.push(gold.r, gold.g, gold.b);
        }
        spray(
          broad,
          color,
          x + l * sin(a),
          y + r * (rand() - 0.5) * 0.66,
          z + l * cos(a),
          r,
          r * aspect,
          a,
        );
      }
    }
    function tree(x, z, h) {
      const b=wood;
      const y = map.level(x, z) - 0.12;
      const evergreen = rand() < (map.kind === 1 ? 0.78 : 0.23);
      const far = hypot(x, z) > 24;
      const variety = Math.abs(Math.floor(x * 5.1 + z * 31.4)) % 9;
      const birch = variety === 0 || variety === 3,
        fruit = variety === 4 || variety === 7;
      const bark = birch && !evergreen ? 0xb2a384 : 0x604935;
      if (!evergreen && fruit) h *= 0.78;
      b.pole(bark, x, y + h * 0.38, z, h * 0.045, h * 0.83, h * 0.013, 6);
      if (evergreen) {
        for (let i = 0; i < 5; i++) {
          const k = i / 5;
          for (let j = 0; j < 4; j++)
            spray(
              pines,
              new T.Color([0x345644, 0x3f5d45, 0x2e5041][variety % 3]).multiplyScalar(
                0.79 + k * 0.77 + rand() * 0.2,
              ),
              x,
              y + h * (0.4 + k * 0.52),
              z,
              h * (0.33 - k * 0.21) * (0.75 + variety * 0.054),
              h * 0.25,
              j * 0.87 + i,
            );
        }
      } else {
        const c = treeColours[Math.floor(rand() * treeColours.length)];
        for (let i = 0; i < (far ? 3 : 6); i++) {
          const a = i * 2.4,
            l = i === 0 ? 0 : h * (0.16 + 0.1 * rand()) * (birch ? 0.53 : 1),
            px = x + l * cos(a),
            pz = z + l * sin(a);
          const py = y + h * (i === 0 ? 0.875 : 0.53 + rand() * 0.29);
          const elbow = [x + (px - x) * 0.56, y + h * 0.45, z + (pz - z) * 0.62];
          b.beam(bark, [x, y + h * 0.31, z], elbow, h * 0.032);
          b.beam(bark, elbow, [px, py, pz], h * 0.022);
          if (!far)
            for (const side of [-1, 1]) {
              const tip = [
                px + h * 0.128 * cos(a + side),
                py + h * (0.094 + i * 0.018),
                pz + h * 0.128 * sin(a + side),
              ];
              b.beam(bark, [px, py, pz], tip, h * 0.011);
              b.beam(
                bark,
                tip,
                [tip[0] + h * 0.08 * sin(a), tip[1] + h * 0.062, tip[2] - h * 0.08 * cos(a)],
                h * 0.006,
              );
            }
          const size = birch ? 0.145 : fruit ? 0.242 : 0.289;
          const autumn = [0xbd6536, 0xb57c31, 0xd49742, 0x9d402b, 0xd9aa51, 0x9f7335][variety % 6];
          crown(
            px,
            py,
            pz,
            h * (size + rand() * 0.084),
            c,
            far ? 4 : 7,
            birch ? 1.76 : fruit ? 0.72 : 0.89,
            fruit,
            autumn,
          );
        }
      }
    }
    const trails = [...Land.bridleways(map).routes.values()].map(r=>r.out.path);
    const verges=map.walks.map(id=>Land.bench(map.sites[id]));
    const clearance = (x, z, pad) =>
      verges.every(spot=>hypot(x-spot.x,z-spot.z)>0.97+pad) &&
      [map.yard,map.annex].every(id=>{
        const yard=map.sites[id];
        return Math.abs(x-yard.x)>2.62+pad || Math.abs(z-yard.z)>2.51+pad;
      }) &&
      !(x>17.6-pad && x<24.4+pad && z>11.8-pad && z<16.5+pad) &&
      !paths.some(({ends})=>distance(x,z,...ends)<1.08+pad) &&
      !trails.some(path=>path.some((a,i)=>i && distance(x,z,path[i-1],a)<0.87+pad)) &&
      hypot(x - 10, z + 9.3) > 3.13 + pad &&
      map.sites.every(
        (s) => hypot(x - s.x, z - s.z) > (s.type === 'Field' ? 3.68 : s.id === 0 ? 3 : 1.74) + pad,
      );
    for (let i = 0; i < 1650; i++) {
      const a = rand() * 2 * PI,
        r = 6 + rand() * 36;
      const x = cos(a) * r,
        z = sin(a) * r;
      if (map.river(x, z) < 0.98 || road(x, z) < 0.93 || !clearance(x, z, 0.4)) continue;
      if (Land.treeHeight(map,x,z,6)<1.7) continue;
      if (trunks.some((p) => hypot(x - p.x, z - p.z) < (r > 21 ? 1.78 : 2.07))) continue;
      if (r < 16 && z > 2 && x < 6 && x > -11 && rand() < 0.9) continue;
      const height=Land.treeHeight(map,x,z,(2.4 + rand() * 3.3) * (r < 12 ? 0.73 : 1));
      trunks.push({ x, z, height });
      tree(x, z, height);
    }
    for (let i = 0; i < 2800; i++) {
      const x = rand() * 54 - 27,
        z = rand() * 51 - 26,
        y = map.level(x, z);
      const shore = map.river(x, z);
      if (shore < -0.72 || road(x, z) < 0.27 || !clearance(x, z, -0.36)) continue;
      if (map.kind === 1 && shore >= 1.1 && rand() < 0.38) {
        const tint = [0xa26586, 0x976594, 0xba7ea0, 0x865484, 0x805467][i % 5];
        crown(x, y + 0.18, z, 0.39 + rand() * 0.47, tint, 5, 0.56, false, 0x955c53);
      } else if (shore < 1.1 || rand() < 0.21) {
        const r = (shore < 1.1 ? 0.44 : 0.27) * rand() + 0.068;
        b.orb(rand() < 0.5 ? 0x938a75 : 0x827d6d, x, y, z, r, r * 0.7, r * 0.83);
      } else if (rand() < 0.52) crown(x, y + 0.23, z, 0.27 + rand() * 0.52, treeColours[i % 7], 5);
    }
    if (map.kind === 1) {
      // Granite shelves at the water's edge and above the pasture.
      for (let j = 0; j < 220; j++) {
        const z = rand() * 39 - 20;
        const x = j < 95 ? map.bank(z) - rand() * 1.22 : rand() * 39 - 18;
        if (!clearance(x, z, 0.04) || road(x, z) < 1.12 || hypot(x, z) < 6) continue;
        const r = j < 95 ? 0.34 + rand() * 0.77 : 0.48 + rand() * 0.89;
        const y = map.level(x, z);
        b.orb(0x747679, x, y, z, r, r * (j < 95 ? 0.87 : 1.28), r * 0.91);
        b.orb(0x979797, x - 0.42 * r, y, z + 0.32 * r, r * 0.88, r * 0.88, r * 0.84);
      }
    }
    const up = new T.Vector3(0, 1, 0);
    for (let i = 0; i < 15700; i++) {
      const x = rand() * 44 - 22,
        z = rand() * 44 - 22,
        y = map.level(x, z);
      if (y < 0.14 || road(x, z) < -0.04 || !clearance(x, z, -0.42)) continue;
      const h = 0.06 + rand() ** 2 * 0.23;
      const c = map.kind === 1 ? (i % 2 ? 0x73866b : 0x8c955d) : i % 2 ? 0x94a840 : 0xb5b854;
      for (let j = 0; j < 5; j++) {
        const dx = rand() * 0.16 - 0.08,
          dz = rand() * 0.16 - 0.08;
        grass.triangle(
          c,
          [x + dx - 0.018, y - 0.02, z + dz],
          [x + dx + 0.018, y - 0.02, z + dz + 0.035],
          [x + dx * 2, y + h * rand() + 0.046, z + dz * 2],
          up,
        );
      }
      if (rand() < 0.068)
        b.orb([0xf9d05c, 0xf9e9c2, 0xc64728][i % 3], x, y + h * 0.7, z, 0.047, 0.035, 0.047);
    }
    const trees = [grass.mesh(false),wood.mesh()];
    for (const batch of [broad, pines]) {
      const mesh = batch.mesh();
      mesh.geometry.setAttribute('uv', new T.Float32BufferAttribute(batch.uv, 2));
      if (batch === broad) {
        // Interleave leaf sprays from different crowns. Adjusting the draw
        // range changes the canopy and its shadow without rebuilding the wood.
        const count = batch.vertices.length / 18;
        const order = Array.from({ length: count }, (_, i) => i);
        for (let i = count - 1; i > 0; i--) {
          const j = Math.floor(rand() * (i + 1));
          [order[i], order[j]] = [order[j], order[i]];
        }
        const indices = new Uint32Array(count * 6);
        for (let i = 0; i < indices.length; i++) indices[i] = order[Math.floor(i / 6)] * 6 + (i % 6);
        mesh.geometry.setIndex(new T.BufferAttribute(indices, 1));
        mesh.geometry.setAttribute('bud', new T.Float32BufferAttribute(bud, 3));
        mesh.geometry.setAttribute('fall', new T.Float32BufferAttribute(fall, 3));
      }
      trees.push(mesh);
    }
    return trees;
  }
  function scenery(map, mat) {
    const rand = Land.random(map.seed + 931),
      b = new Batch(mat.solid);
    const group = new T.Group(),
      road = roadMap(map);
    const water = stream(map);
    const turf=terrain(map, mat, road, rand);
    group.add(turf,water);
    bridge(map, b);
    const paths=Wildlife.clearings(map);
    const trunks=[], woods = forest(map, mat, road, b, rand,trunks,paths);
    const leaves = woods.find((mesh) => mesh.material === mat.leaves).geometry;
    group.add(...woods);
    // A grazing flock occupies the pasture between the two outer lanes.
    const flock = [];
    for (const [x, z, cow] of [
      [10.57, -9.12], [11.26, -9.95], [13.48, -10.14],
      [12.43, -10.08], [9.12, -9.64], [7.96, -8.29],
      [12.06, -10.92, true], [9.84, -11.38, true],
      [11.92, -12.77, true], [9.51, -12.91, true],
    ]) {
      if (map.river(x, z) < 1.34 || (cow && flock.filter(q => q.cow).length >= 2)) continue;
      const wool = new Batch(mat.solid), face = new Batch(mat.solid), animal = new T.Group();
      const body = cow ? 0x9e4928 : 0xf3e6c9, dark = cow ? 0x643121 : 0x594735;
      wool.orb(body, 0, 0.365, 0, 0.222, 0.24, cow ? 0.425 : 0.349, true);
      const tuft=new Batch(mat.solid);
      for (const side of [-1, 1]) {
        face.orb(dark, side * 0.128, 0.016, 0.048, 0.075, 0.031, 0.044);
        face.orb(0x271c15, side * 0.08, 0.005, 0.163, 0.016);
        if (cow) {
          wool.orb(0xefe4d4, side * 0.186, 0.393, side * 0.078, 0.052, 0.151, 0.126, true);
          face.beam(0xf8dda3, [0, 0.077, 0.036], [side * 0.161, 0.146, 0.089], 0.041);
        }
      }
      face.orb(dark, 0, -0.035, 0.085, 0.104, 0.142, 0.142, true);
      face.orb(body, 0, 0.057, 0.052, 0.118, 0.089, 0.122);
      if (cow) {
        face.orb(0xca8876, 0, -0.113, 0.202, 0.102, 0.061, 0.065);
        tuft.beam(dark,[0,0,0],[0,-0.281,-0.078],0.025);
        tuft.orb(0x492920,0,-0.277,-0.079,0.024,0.059,0.024,true);
        animal.scale.setScalar(1.46);
      }
      if (!cow) tuft.orb(body,0,-0.047,-0.02,0.048,0.08,0.045,true);
      const nod=face.mesh(), tail=tuft.mesh();
      tail.position.set(0,0.431,cow ? -0.396 : -0.326);
      nod.position.set(0, 0.408, cow ? 0.392 : 0.308);
      Wildlife.hooves(animal,wool.mesh(),nod,tail,cow ? 'cow' : 'sheep',body,dark);
      group.add(animal);
      flock.push({ x, z, cow, animal });
    }
    group.add(b.mesh());
    const wildlife=Wildlife.create(map,paths,mat,group,turf.userData.surface);
    return { group, water, flock, leaves, trunks, wildlife, extend:turf.userData.extend, surface:turf.userData.surface };
  }
  return { materials, scenery, field };
})();
