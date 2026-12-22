// Evergreen's static subset of glTF 2.0. Share mesh data across repeated
// ornaments, wire segments and foil instead of expanding every triangle or
// requiring the importing application to support GPU instancing extensions.
function treeModel(T = THREE) {
  const doc = {
    asset: { version: '2.0', generator: 'Evergreen' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [],
    meshes: [],
    materials: [],
    textures: [],
    images: [],
    accessors: [],
    bufferViews: [],
    buffers: [{ byteLength: 0 }],
  };
  const chunks = [],
    primitives = new Map(),
    materialIds = new Map(),
    meshIds = new Map();
  const identity = new T.Matrix4();
  const padding = (length) => (4 - (length % 4)) % 4;
  function view(data, target) {
    const byteLength = data.byteLength ?? data.size;
    const buffer = doc.buffers[0];
    const id = doc.bufferViews.push({ buffer: 0, byteOffset: buffer.byteLength, byteLength, target }) - 1;
    chunks.push(data, new Uint8Array(padding(byteLength)));
    buffer.byteLength += byteLength + padding(byteLength);
    return id;
  }
  function floats(data, type, count, bounds) {
    return (
      doc.accessors.push({
        bufferView: view(data, 34962),
        componentType: 5126,
        type,
        count,
        ...bounds,
      }) - 1
    );
  }
  function geometry(g, textured) {
    if (primitives.has(g)) return primitives.get(g);
    const { position, normal, color, uv } = g.attributes;
    g.computeBoundingBox();
    const { min, max } = g.boundingBox;
    const attributes = {
      POSITION: floats(position.array, 'VEC3', position.count, { min: min.toArray(), max: max.toArray() }),
    };
    // Collapsed lathe poles have no well-defined normal. glTF requires unit vectors.
    const normals = new Float32Array(normal.array.length);
    const v = new T.Vector3();
    for (let i = 0; i < normal.count; i++) {
      v.fromBufferAttribute(normal, i);
      if (!v.lengthSq()) v.set(0, 1, 0);
      v.normalize().toArray(normals, i * 3);
    }
    attributes.NORMAL = floats(normals, 'VEC3', normal.count);
    if (color)
      attributes.COLOR_0 = floats(
        color.array.map((n) => Math.min(1, Math.max(0, n))),
        'VEC3',
        color.count,
      );
    if (textured) {
      // Three flips the generated canvas textures on upload. glTF uses top-left UVs.
      const coords = uv.array.slice();
      for (let i = 1; i < coords.length; i += 2) coords[i] = 1 - coords[i];
      attributes.TEXCOORD_0 = floats(coords, 'VEC2', uv.count);
    }
    const primitive = { attributes };
    if (g.index) {
      primitive.indices =
        doc.accessors.push({
          bufferView: view(g.index.array, 34963),
          componentType: g.index.array instanceof Uint32Array ? 5125 : 5123,
          type: 'SCALAR',
          count: g.index.count,
        }) - 1;
    }
    primitives.set(g, primitive);
    return primitive;
  }
  async function material(surface, tint) {
    const rgb = tint.toArray().map((n) => Math.min(1, Math.max(0, n)));
    const key = [surface.id, ...rgb].join(',');
    if (materialIds.has(key)) return materialIds.get(key);
    const pbr = {
      baseColorFactor: [...rgb, 1],
      metallicFactor: surface.metalness ?? 0,
      roughnessFactor: surface.roughness ?? 0.35,
    };
    const m = { pbrMetallicRoughness: pbr, doubleSided: surface.side === T.DoubleSide };
    if (surface.isShaderMaterial || surface.isMeshBasicMaterial) m.emissiveFactor = rgb;
    else if (surface.emissiveIntensity && surface.emissive?.getHex())
      m.emissiveFactor = surface.emissive.clone().multiplyScalar(surface.emissiveIntensity).toArray();
    if (surface.alphaTest) {
      m.alphaMode = 'MASK';
      m.alphaCutoff = surface.alphaTest;
    }
    if (surface.map) {
      const png = await new Promise((resolve) => surface.map.image.toBlob(resolve, 'image/png'));
      if (!png) throw Error('Could not encode a tree texture');
      const source = doc.images.push({ bufferView: view(png), mimeType: 'image/png' }) - 1;
      pbr.baseColorTexture = { index: doc.textures.push({ source }) - 1 };
    }
    const id = doc.materials.push(m) - 1;
    materialIds.set(key, id);
    return id;
  }
  function node(parent, name, matrix) {
    const n = { name };
    if (matrix && !matrix.equals(identity)) n.matrix = matrix.toArray().map((v) => Number(v.toPrecision(8)));
    const id = doc.nodes.push(n) - 1;
    if (parent) (parent.children ??= []).push(id);
    return n;
  }
  async function add(parent, part) {
    const { geometry: g, material: surface, matrix, name } = part;
    const id = await material(surface, part.tint ?? surface.color);
    const key = g.id + '/' + id;
    if (!meshIds.has(key)) {
      const primitive = { ...geometry(g, !!surface.map), material: id };
      meshIds.set(key, doc.meshes.push({ primitives: [primitive] }) - 1);
    }
    node(parent, name, matrix).mesh = meshIds.get(key);
  }
  function blob() {
    const json = new TextEncoder().encode(JSON.stringify(doc));
    const jsonPad = new Uint8Array(padding(json.length)).fill(32);
    const jsonLength = json.length + jsonPad.length,
      binLength = doc.buffers[0].byteLength;
    // 12-byte GLB header followed by JSON and BIN chunks, each with an 8-byte header.
    return new Blob(
      [
        new Uint32Array([0x46546c67, 2, 28 + jsonLength + binLength, jsonLength, 0x4e4f534a]),
        json,
        jsonPad,
        new Uint32Array([binLength, 0x004e4942]),
        ...chunks,
      ],
      { type: 'model/gltf-binary' },
    );
  }
  return { node, add, blob };
}
if (typeof module !== 'undefined') module.exports = treeModel;

async function exportTreeGLB(state) {
  // Snapshot before yielding. Never reparent the live meshes or change the
  // renderer quality, the camera, an ornament's swing or the running lights.
  const { size, pieces } = Design.decode(Design.encode(state));
  await new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)));
  const model = treeModel();
  const tree = model.node(null, 'Evergreen');
  const height = Design.sizes[size];
  const group = new THREE.Group();
  // The compact fir uses alpha-cut needle sprays instead of individual needles.
  const fir = createFir(group, height, true, { treeOnly: true });
  try {
    const { root } = fir;
    root.updateMatrix();
    const trunk = model.node(tree, 'Fraser fir', root.matrix);
    for (const mesh of root.children) await model.add(trunk, mesh);
    if (pieces.length) {
      const decorations = model.node(tree, 'Decorations');
      decorations.scale = root.scale.toArray();
      const objects = createDecor(group, height, true, pieces, { model: true });
      for (const { piece: p, parts, matrix } of objects) {
        const label =
          p.type === 'light'
            ? Design.lights[p.palette][0] + ' lights'
            : p.type === 'tinsel'
              ? Design.tinsel[p.style][0] + ' tinsel'
              : (p.type === 'top' ? Design.toppers : Design.ornaments)[p.item][0];
        const item = model.node(decorations, label, matrix);
        for (const part of parts) await model.add(item, part);
      }
    }
    return model.blob();
  } finally {
    fir.dispose();
  }
}
