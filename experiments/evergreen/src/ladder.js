'use strict';

function createLadder() {
  const ladder = new THREE.Group();
  const wood = [],
    brass = [],
    pins = [],
    rubber = [];
  const v = (x, y, z) => new THREE.Vector3(x, y, z);
  const span = (y) => 0.29 - 0.05 * y;
  const depth = (y) => 0.49 - 0.22 * y;
  const gold = 0xe4b369;
  const black = 0x292321;

  function piece(batch, colour, x, y, z, w, h, d, rotation = new THREE.Quaternion()) {
    batch.push([new THREE.Matrix4().compose(v(x, y, z), rotation, v(w, h, d)), colour]);
  }

  for (const side of [-1, 1]) {
    for (const face of [-1, 1]) {
      const rail = (y) => v(side * span(y), y, face * depth(y));
      const direction = rail(1.91).sub(rail(0.04));
      const length = direction.length();
      const rotation = new THREE.Quaternion().setFromUnitVectors(v(0, 1, 0), direction.normalize());
      piece(wood, 0xa36236, ...rail(0.975).toArray(), 0.046, length, 0.068, rotation);
      piece(rubber, black, ...rail(0.042).toArray(), 0.057, 0.084, 0.09);
      piece(brass, gold, ...rail(0.09).toArray(), 0.05, 0.016, 0.073, rotation);
    }
    // Hinge plate and folding spreader with three exposed pivot heads.
    for (const y of [1.84, 0.98]) {
      const x = side * (span(y) + 0.029);
      piece(brass, 0xba8041, x, y, 0, 0.014, y > 1 ? 0.086 : 0.035, depth(y) * 2 + 0.052);
      for (const z of [-depth(y), 0, depth(y)]) {
        const diameter = z === 0 ? 0.041 : 0.023;
        piece(pins, gold, x + side * 0.01, y, z, 0.01, diameter, diameter);
      }
    }
  }

  for (const y of [0.38, 1.04, 1.68]) {
    piece(wood, 0x89502f, 0, y, -depth(y), 2 * span(y), 0.06, 0.029);
  }
  for (let step = 1; step <= 8; step++) {
    const top = step === 8;
    const y = top ? 1.95 : step * 0.26;
    const z = top ? 0 : depth(y);
    const w = top ? 0.44 : 2 * span(y) - 0.034;
    const d = top ? 0.32 : 0.155;
    piece(wood, top ? 0xc48244 : 0xb87740, 0, y - 0.023, z, w, 0.046, d);
    piece(brass, gold, 0, y - 0.013, z + d / 2, w, 0.006, 0.003);
    for (const offset of [-0.28, 0, 0.28]) {
      piece(rubber, black, 0, y, z + d * offset, w - 0.044, 0.003, 0.012);
    }
    if (!top)
      for (const side of [-1, 1]) {
        piece(pins, gold, side * (span(y) + 0.024), y - 0.023, z, 0.009, 0.019, 0.019);
      }
  }

  const box = new THREE.BoxGeometry();
  const bolt = new THREE.CylinderGeometry(0.5, 0.5, 1, 12).rotateZ(Math.PI / 2);
  const metal = new THREE.MeshStandardMaterial({ metalness: 0.82, roughness: 0.29 });
  function batch(parts, geometry, material) {
    const mesh = new THREE.InstancedMesh(geometry, material, parts.length);
    parts.forEach(([matrix, colour], i) => {
      mesh.setMatrixAt(i, matrix);
      mesh.setColorAt(i, new THREE.Color(colour));
    });
    mesh.castShadow = mesh.receiveShadow = true;
    ladder.add(mesh);
  }
  batch(wood, box, new THREE.MeshStandardMaterial({ roughness: 0.48 }));
  batch(rubber, box, new THREE.MeshStandardMaterial({ roughness: 0.9 }));
  batch(brass, box, metal);
  batch(pins, bolt, metal);
  return ladder;
}
