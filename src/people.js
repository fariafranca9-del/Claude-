export function createPeople(THREE, scene, { count = 48, radius = 220, seed = 0x51f15e } = {}) {
  let state = typeof seed === 'number' ? seed >>> 0 : hashSeed(String(seed));
  if (state === 0) state = 0x6d2b79f5;
  const random = () => {
    state = (state + 0x6d2b79f5) | 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
  const choose = (items) => items[Math.floor(random() * items.length)];
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const lerpAngle = (from, to, amount) => {
    const difference = Math.atan2(Math.sin(to - from), Math.cos(to - from));
    return from + difference * amount;
  };

  const palettes = {
    skin: [0xd99c70, 0xf0bd91, 0xb87953, 0x8e573d, 0xe7ad82, 0x704632, 0xc98b66, 0xf3caa5],
    hair: [0x241d1c, 0x49332a, 0x76513a, 0x17191c, 0x9a6940, 0x392c36, 0xd0a36f],
    tops: [0x355d72, 0xb85c4a, 0x476b55, 0xd1a34b, 0x665b83, 0xeee2cc, 0x323d4d, 0xc78162, 0x6a8c91, 0x874f64, 0xc7c8b7],
    bottoms: [0x344354, 0x514b47, 0x263645, 0x76604d, 0x45495b, 0x6a7569, 0x292d32],
    shoes: [0x28272a, 0x40372f, 0xeee6d9, 0x4c5558, 0x7d4638],
  };
  const sharedMaterial = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.82,
    metalness: 0,
  });
  const sphere = new THREE.SphereGeometry(1, 12, 10);
  const box = new THREE.BoxGeometry(1, 1, 1);
  const people = [];
  const ownedGeometries = [];
  const ownedSkeletons = [];

  const boneNames = ['hips', 'spine', 'head', 'leftUpperArm', 'leftForearm', 'leftHand',
    'rightUpperArm', 'rightForearm', 'rightHand', 'leftThigh', 'leftShin',
    'rightThigh', 'rightShin'];
  const boneParents = [-1, 0, 1, 1, 3, 4, 1, 6, 7, 0, 9, 0, 11];

  function makeRig() {
    const bones = boneNames.map((name) => {
      const bone = new THREE.Bone();
      bone.name = name;
      return bone;
    });
    const positions = [
      [0, 0.82, 0], [0, 0.12, 0], [0, 0.50, 0],
      [-0.23, 0.32, 0], [-0.30, -0.30, 0], [-0.24, -0.27, 0],
      [0.23, 0.32, 0], [0.30, -0.30, 0], [0.24, -0.27, 0],
      [-0.12, -0.03, 0], [0, -0.40, 0],
      [0.12, -0.03, 0], [0, -0.40, 0],
    ];
    bones.forEach((bone, index) => {
      bone.position.set(...positions[index]);
      if (boneParents[index] >= 0) bones[boneParents[index]].add(bone);
    });
    const skeleton = new THREE.Skeleton(bones);
    bones[0].updateMatrixWorld(true);
    skeleton.calculateInverses();
    return { bones, skeleton };
  }

  function makeCharacterGeometry(palette, style) {
    const positions = [];
    const normals = [];
    const colors = [];
    const skinIndices = [];
    const skinWeights = [];
    const indices = [];

    function addPart(source, position, scale, color, boneIndex, rotationZ = 0) {
      const quaternion = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), rotationZ);
      const matrix = new THREE.Matrix4().compose(
        new THREE.Vector3(position[0], position[1], position[2]),
        quaternion,
        new THREE.Vector3(scale[0], scale[1], scale[2]),
      );
      const vertexOffset = positions.length / 3;
      const sourcePositions = source.attributes.position;
      const sourceNormals = source.attributes.normal;
      const tint = new THREE.Color(color);
      const normalMatrix = new THREE.Matrix3().getNormalMatrix(matrix);
      const vertex = new THREE.Vector3();
      const normal = new THREE.Vector3();
      for (let i = 0; i < sourcePositions.count; i++) {
        vertex.fromBufferAttribute(sourcePositions, i).applyMatrix4(matrix);
        normal.fromBufferAttribute(sourceNormals, i).applyMatrix3(normalMatrix).normalize();
        positions.push(vertex.x, vertex.y, vertex.z);
        normals.push(normal.x, normal.y, normal.z);
        colors.push(tint.r, tint.g, tint.b);
        skinIndices.push(boneIndex, 0, 0, 0);
        skinWeights.push(1, 0, 0, 0);
      }
      const sourceIndices = source.index;
      if (sourceIndices) {
        for (let i = 0; i < sourceIndices.count; i++) indices.push(vertexOffset + sourceIndices.getX(i));
      } else {
        for (let i = 0; i < sourcePositions.count; i++) indices.push(vertexOffset + i);
      }
    }

    const ellipsoid = (p, s, c, b = 1, r = 0) => addPart(sphere, p, s, c, b, r);
    const cuboid = (p, s, c, b, r = 0) => addPart(box, p, s, c, b, r);
    const skin = palette.skin;

    // Layered clothing gives the simple silhouette readable shape and contrast.
    ellipsoid([0, 1.055, 0], [0.255, 0.34, 0.155], palette.top, 1);
    ellipsoid([0, 0.793, 0], [0.205, 0.135, 0.132], palette.bottom, 0);
    ellipsoid([0, 1.354, 0], [0.064, 0.105, 0.064], skin, 1);
    ellipsoid([0, 1.495, 0], [0.145, 0.185, 0.132], skin, 2);

    // Hair cap and a few silhouette accents vary the head shape between people.
    ellipsoid([0, 1.605, -0.012], [0.15, style.longHair ? 0.145 : 0.105, 0.14], palette.hair, 2);
    if (style.fringe) {
      ellipsoid([0, 1.555, 0.107], [0.112, 0.045, 0.038], palette.hair, 2, style.fringeTilt);
    }
    if (style.longHair) {
      ellipsoid([-0.127, 1.465, -0.035], [0.044, 0.17, 0.075], palette.hair, 2, -0.12);
      ellipsoid([0.127, 1.465, -0.035], [0.044, 0.17, 0.075], palette.hair, 2, 0.12);
    } else if (style.curls) {
      for (let i = 0; i < 3; i++) {
        const x = (i - 1) * 0.085;
        ellipsoid([x, 1.67 + (i === 1 ? 0.018 : 0), -0.025], [0.055, 0.055, 0.065], palette.hair, 2);
      }
    }

    // Face details sit on the forward (+z) side of the head.
    ellipsoid([-0.058, 1.515, 0.118], [0.025, 0.026, 0.014], 0xf5e7d4, 2);
    ellipsoid([0.058, 1.515, 0.118], [0.025, 0.026, 0.014], 0xf5e7d4, 2);
    ellipsoid([-0.058, 1.515, 0.132], [0.011, 0.015, 0.008], 0x302728, 2);
    ellipsoid([0.058, 1.515, 0.132], [0.011, 0.015, 0.008], 0x302728, 2);
    ellipsoid([-0.057, 1.548, 0.12], [0.031, 0.009, 0.013], palette.hair, 2, -0.08);
    ellipsoid([0.057, 1.548, 0.12], [0.031, 0.009, 0.013], palette.hair, 2, 0.08);
    ellipsoid([0, 1.48, 0.13], [0.022, 0.038, 0.028], skin, 2);
    ellipsoid([0, 1.438, 0.127], [0.034, 0.009, 0.012], 0x7f4b43, 2);
    ellipsoid([-0.15, 1.485, 0], [0.027, 0.04, 0.032], skin, 2);
    ellipsoid([0.15, 1.485, 0], [0.027, 0.04, 0.032], skin, 2);

    // Arms have separate upper and lower segments so the swing reads clearly.
    for (const side of [-1, 1]) {
      const armBone = side < 0 ? 3 : 6;
      const forearmBone = side < 0 ? 4 : 7;
      const handBone = side < 0 ? 5 : 8;
      ellipsoid([side * 0.34, 1.105, 0], [0.092, 0.205, 0.095], palette.top, armBone, -side * 0.1);
      ellipsoid([side * 0.455, 0.845, 0], [0.074, 0.19, 0.077], palette.sleeves, forearmBone, -side * 0.05);
      ellipsoid([side * 0.49, 0.635, 0.012], [0.058, 0.083, 0.055], skin, handBone);

      const thighBone = side < 0 ? 9 : 11;
      const shinBone = side < 0 ? 10 : 12;
      ellipsoid([side * 0.12, 0.57, 0], [0.112, 0.255, 0.118], palette.bottom, thighBone, side * 0.025);
      ellipsoid([side * 0.12, 0.205, 0.008], [0.083, 0.22, 0.09], palette.bottom, shinBone);
      cuboid([side * 0.12, 0.075, 0.075], [0.13, 0.095, 0.235], palette.shoes, shinBone);
      if (style.cuff) {
        ellipsoid([side * 0.12, 0.105, 0], [0.089, 0.035, 0.094], palette.socks, shinBone);
      }
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
    geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
    geometry.setIndex(indices);
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    return geometry;
  }

  const total = Math.max(0, Math.floor(count));
  for (let i = 0; i < total; i++) {
    const skin = choose(palettes.skin);
    const top = choose(palettes.tops);
    const palette = {
      skin,
      hair: choose(palettes.hair),
      top,
      sleeves: random() < 0.48 ? top : choose(palettes.tops),
      bottom: choose(palettes.bottoms),
      shoes: choose(palettes.shoes),
      socks: choose(palettes.tops),
    };
    const style = {
      longHair: random() < 0.25,
      curls: random() < 0.3,
      fringe: random() < 0.48,
      fringeTilt: (random() - 0.5) * 0.45,
      cuff: random() < 0.25,
    };
    const { bones, skeleton } = makeRig();
    const geometry = makeCharacterGeometry(palette, style);
    const mesh = new THREE.SkinnedMesh(geometry, sharedMaterial);
    mesh.add(bones[0]);
    mesh.bind(skeleton);
    mesh.frustumCulled = false;
    const root = new THREE.Group();
    root.add(mesh);
    scene.add(root);
    ownedGeometries.push(geometry);
    ownedSkeletons.push(skeleton);

    const angle = random() * Math.PI * 2;
    const laneRadius = radius * (0.18 + random() * 0.78);
    const direction = random() < 0.5 ? -1 : 1;
    const position = new THREE.Vector3(
      Math.cos(angle) * laneRadius,
      0,
      Math.sin(angle) * laneRadius,
    );
    const tangent = direction > 0 ? angle + Math.PI / 2 : angle - Math.PI / 2;
    const heading = tangent + (random() - 0.5) * 0.28;
    root.position.copy(position);
    root.rotation.y = heading;
    people.push({
      root,
      bones,
      position,
      laneRadius,
      direction,
      heading,
      phase: random() * Math.PI * 2,
      stride: 0.8 + random() * 0.5,
      speed: 0.72 + random() * 0.62,
      wander: random() * Math.PI * 2,
    });
  }

  let disposed = false;
  return {
    update(dt, playerPosition) {
      if (disposed) return;
      const delta = clamp(Number.isFinite(dt) ? dt : 0, 0, 0.1);
      const playerX = playerPosition && Number.isFinite(playerPosition.x) ? playerPosition.x : Infinity;
      const playerZ = playerPosition && Number.isFinite(playerPosition.z) ? playerPosition.z : Infinity;
      const hasPlayer = Number.isFinite(playerX) && Number.isFinite(playerZ);

      for (const person of people) {
        const { root, bones, position } = person;
        const radialLength = Math.hypot(position.x, position.z) || 1;
        const radialX = position.x / radialLength;
        const radialZ = position.z / radialLength;
        const angle = Math.atan2(position.z, position.x);
        const tangentHeading = angle + person.direction * Math.PI / 2;
        const tangentX = Math.sin(tangentHeading);
        const tangentZ = Math.cos(tangentHeading);
        const laneError = person.laneRadius - radialLength;
        person.wander += delta * (0.25 + person.speed * 0.08) * (Math.sin(person.phase + angle) * 0.35);
        let desiredX = tangentX + radialX * clamp(laneError * 0.025, -0.4, 0.4) + Math.cos(person.wander) * 0.12;
        let desiredZ = tangentZ + radialZ * clamp(laneError * 0.025, -0.4, 0.4) + Math.sin(person.wander) * 0.12;
        let fleeing = false;
        let playerDistance = Infinity;
        let toPlayerX = 0;
        let toPlayerZ = 0;
        if (hasPlayer) {
          toPlayerX = playerX - position.x;
          toPlayerZ = playerZ - position.z;
          playerDistance = Math.hypot(toPlayerX, toPlayerZ);
          if (playerDistance < 13) {
            fleeing = true;
            const awayX = playerDistance > 0.001 ? -toPlayerX / playerDistance : radialX;
            const awayZ = playerDistance > 0.001 ? -toPlayerZ / playerDistance : radialZ;
            const urgency = 1 - playerDistance / 13;
            desiredX = desiredX * (1 - urgency * 0.72) + awayX * (urgency * 2.4);
            desiredZ = desiredZ * (1 - urgency * 0.72) + awayZ * (urgency * 2.4);
          }
        }

        const desiredHeading = Math.atan2(desiredX, desiredZ);
        person.heading = lerpAngle(person.heading, desiredHeading, clamp(delta * (fleeing ? 3.8 : 1.5), 0, 1));
        const walkSpeed = person.speed * person.stride;
        const movementSpeed = fleeing ? walkSpeed * 1.8 : walkSpeed;
        position.x += Math.sin(person.heading) * movementSpeed * delta;
        position.z += Math.cos(person.heading) * movementSpeed * delta;
        const distanceFromCenter = Math.hypot(position.x, position.z);
        const outerLimit = Math.max(4, radius * 0.99);
        if (distanceFromCenter > outerLimit) {
          const correction = outerLimit / distanceFromCenter;
          position.x *= correction;
          position.z *= correction;
          person.heading = lerpAngle(person.heading, Math.atan2(-position.x, -position.z), 0.08);
        }
        if (distanceFromCenter < Math.max(2, radius * 0.12)) {
          person.heading = lerpAngle(person.heading, Math.atan2(position.x, position.z), 0.05);
        }
        root.position.copy(position);
        root.rotation.y = person.heading;

        const gaitRate = (fleeing ? 2.25 : 1) * (1.3 + movementSpeed * 1.1);
        person.phase += delta * gaitRate;
        const swing = Math.sin(person.phase) * (fleeing ? 0.72 : 0.43);
        bones[9].rotation.x = swing;
        bones[11].rotation.x = -swing;
        bones[10].rotation.x = Math.max(0, -swing) * 0.46;
        bones[12].rotation.x = Math.max(0, swing) * 0.46;
        bones[3].rotation.x = -swing * 0.68;
        bones[6].rotation.x = swing * 0.68;
        bones[4].rotation.x = -0.06 + Math.max(0, swing) * 0.2;
        bones[7].rotation.x = -0.06 + Math.max(0, -swing) * 0.2;
        bones[1].rotation.z = Math.sin(person.phase * 0.5) * 0.025;
        bones[1].rotation.x = Math.sin(person.phase * 2) * 0.018;

        let lookYaw = 0;
        if (hasPlayer && playerDistance < 26 && playerDistance > 0.001) {
          const targetHeading = Math.atan2(toPlayerX, toPlayerZ);
          lookYaw = clamp(Math.atan2(
            Math.sin(targetHeading - person.heading),
            Math.cos(targetHeading - person.heading),
          ), -0.72, 0.72);
        }
        bones[2].rotation.y = lookYaw;
        bones[2].rotation.x = hasPlayer && playerDistance < 18
          ? clamp(Math.atan2(1.48 - (playerPosition.y || 0), playerDistance) - 0.12, -0.32, 0.38)
          : 0;
      }
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const person of people) scene.remove(person.root);
      for (const skeleton of ownedSkeletons) skeleton.dispose();
      for (const geometry of ownedGeometries) geometry.dispose();
      sphere.dispose();
      box.dispose();
      sharedMaterial.dispose();
      people.length = 0;
    },
  };
}

function hashSeed(value) {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}
