const assert = require('node:assert/strict');
const test = require('node:test');
const THREE = require('./vendor/three.min.js');
const treeModel = require('./src/glb.js');

async function decode(model) {
  const blob = model.blob();
  assert.equal(blob.type, 'model/gltf-binary');
  const data = Buffer.from(await blob.arrayBuffer());
  assert.equal(data.toString('ascii', 0, 4), 'glTF');
  assert.equal(data.readUInt32LE(4), 2);
  assert.equal(data.readUInt32LE(8), data.length);
  const end = 20 + data.readUInt32LE(12);
  assert.equal(end % 4, 0);
  assert.equal(data.toString('ascii', 16, 20), 'JSON');
  const doc = JSON.parse(data.toString('utf8', 20, end));
  assert.equal(data.toString('ascii', end + 4, end + 8), 'BIN\0');
  const bin = data.subarray(end + 8);
  assert.equal(data.readUInt32LE(end), bin.length);
  assert.deepEqual(doc.buffers, [{ byteLength: bin.length }]);
  for (const { byteOffset, byteLength } of doc.bufferViews) {
    assert.equal(byteOffset % 4, 0);
    assert.ok(byteOffset + byteLength <= bin.length);
  }
  return { doc, bin };
}

test('repeat decorations share geometry while preserving transforms and colour', async () => {
  const model = treeModel(THREE);
  const root = model.node(null, 'Evergreen');
  const geometry = new THREE.SphereGeometry(1, 8, 6);
  const material = new THREE.ShaderMaterial();
  for (const y of [1, 2, 3]) {
    await model.add(root, {
      geometry,
      material,
      tint: new THREE.Color(0, 0, y === 2 ? 0 : 0.75),
      matrix: new THREE.Matrix4().makeTranslation(0, y, 0),
    });
  }
  const { doc } = await decode(model);
  assert.equal(doc.meshes.length, 2);
  assert.deepEqual(
    doc.nodes.slice(1).map((n) => n.mesh),
    [0, 1, 0],
  );
  assert.deepEqual(
    doc.nodes.slice(1).map((n) => n.matrix[13]),
    [1, 2, 3],
  );
  const [a, b] = doc.meshes.map((m) => m.primitives[0]);
  assert.deepEqual(a.attributes, b.attributes);
  assert.equal(a.indices, b.indices);
  assert.deepEqual(
    doc.materials.map((m) => m.emissiveFactor),
    [
      [0, 0, 0.75],
      [0, 0, 0],
    ],
  );
});

test('non-indexed triangles and zero normals are portable without altering the source', async () => {
  const model = treeModel(THREE);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0], 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, 2, 0, 0, 1], 3));
  await model.add(model.node(null, 'Fir'), new THREE.Mesh(geometry, new THREE.MeshStandardMaterial()));
  const { doc, bin } = await decode(model);
  const p = doc.meshes[0].primitives[0];
  assert.equal(p.indices, undefined);
  const position = doc.accessors[p.attributes.POSITION];
  assert.deepEqual(position.min, [0, 0, 0]);
  assert.deepEqual(position.max, [1, 1, 0]);
  const normals = doc.bufferViews[doc.accessors[p.attributes.NORMAL].bufferView];
  assert.equal(bin.readFloatLE(normals.byteOffset + 4), 1);
  assert.equal(bin.readFloatLE(normals.byteOffset + 20), 1);
  assert.equal(geometry.attributes.normal.getZ(1), 2);
});
