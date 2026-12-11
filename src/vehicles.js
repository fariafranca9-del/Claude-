export function createVehicleSystem(THREE, scene) {
  const root = new THREE.Group();
  root.name = "vehicle";
  scene.add(root);

  const paint = new THREE.MeshStandardMaterial({
    color: 0x167c83,
    metalness: 0.48,
    roughness: 0.28,
  });
  const paintDark = new THREE.MeshStandardMaterial({
    color: 0x0b414a,
    metalness: 0.42,
    roughness: 0.34,
  });
  const glass = new THREE.MeshPhysicalMaterial({
    color: 0x183744,
    metalness: 0.24,
    roughness: 0.16,
    clearcoat: 0.8,
    transparent: true,
    opacity: 0.88,
    side: THREE.DoubleSide,
  });
  const trim = new THREE.MeshStandardMaterial({
    color: 0x171d22,
    metalness: 0.38,
    roughness: 0.42,
  });
  const chrome = new THREE.MeshStandardMaterial({
    color: 0xaab9b9,
    metalness: 0.82,
    roughness: 0.24,
  });
  const tireMaterial = new THREE.MeshStandardMaterial({
    color: 0x17191b,
    roughness: 0.86,
  });
  const rimMaterial = new THREE.MeshStandardMaterial({
    color: 0x9ca8a9,
    metalness: 0.86,
    roughness: 0.22,
  });
  const innerRimMaterial = new THREE.MeshStandardMaterial({
    color: 0x303a3d,
    metalness: 0.72,
    roughness: 0.35,
  });
  const headlightMaterial = new THREE.MeshStandardMaterial({
    color: 0xd8f7ff,
    emissive: 0x9adfff,
    emissiveIntensity: 1.25,
    metalness: 0.25,
    roughness: 0.2,
  });
  const taillightMaterial = new THREE.MeshStandardMaterial({
    color: 0xc92230,
    emissive: 0x8c0711,
    emissiveIntensity: 0.8,
    metalness: 0.18,
    roughness: 0.24,
  });
  const interiorMaterial = new THREE.MeshStandardMaterial({
    color: 0x252a2c,
    roughness: 0.76,
  });
  const seatMaterial = new THREE.MeshStandardMaterial({
    color: 0x354144,
    roughness: 0.79,
  });

  function addMesh(geometry, material, parent = root, name) {
    const mesh = new THREE.Mesh(geometry, material);
    if (name) mesh.name = name;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  function makeLoft(stations, profile, material, name) {
    const positions = [];
    const indices = [];
    for (const station of stations) {
      for (const [xRatio, yRatio] of profile) {
        positions.push(
          xRatio * station.width,
          station.bottom + yRatio * (station.top - station.bottom),
          station.z,
        );
      }
    }
    const ringSize = profile.length;
    for (let ring = 0; ring < stations.length - 1; ring += 1) {
      for (let point = 0; point < ringSize; point += 1) {
        const next = (point + 1) % ringSize;
        const a = ring * ringSize + point;
        const b = ring * ringSize + next;
        const c = (ring + 1) * ringSize + next;
        const d = (ring + 1) * ringSize + point;
        indices.push(a, b, d, b, c, d);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(positions, 3),
    );
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    return addMesh(geometry, material, root, name);
  }

  function polygon(points, material, name, side = THREE.DoubleSide) {
    const positions = [];
    for (const point of points) positions.push(...point);
    const indices = [];
    for (let i = 1; i < points.length - 1; i += 1) {
      indices.push(0, i, i + 1);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(positions, 3),
    );
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const faceMaterial = material.clone();
    faceMaterial.side = side;
    return addMesh(geometry, faceMaterial, root, name);
  }

  function addBox(width, height, depth, material, position, parent = root, name) {
    const mesh = addMesh(
      new THREE.BoxGeometry(width, height, depth),
      material,
      parent,
      name,
    );
    mesh.position.set(...position);
    return mesh;
  }

  function addTube(points, radius, material, parent = root, tubularSegments = 24) {
    const curve = new THREE.CatmullRomCurve3(
      points.map((point) => new THREE.Vector3(...point)),
    );
    return addMesh(
      new THREE.TubeGeometry(curve, tubularSegments, radius, 6, false),
      material,
      parent,
    );
  }

  const bodyProfile = [
    [-0.78, 0],
    [0.78, 0],
    [0.92, 0.11],
    [1, 0.44],
    [0.98, 0.72],
    [0.85, 0.9],
    [0.58, 0.98],
    [0, 1],
    [-0.58, 0.98],
    [-0.85, 0.9],
    [-0.98, 0.72],
    [-1, 0.44],
    [-0.92, 0.11],
  ];
  makeLoft(
    [
      { z: -2.12, width: 0.78, bottom: 0.35, top: 0.72 },
      { z: -1.94, width: 0.91, bottom: 0.33, top: 0.81 },
      { z: -1.52, width: 0.96, bottom: 0.32, top: 0.84 },
      { z: -0.92, width: 0.94, bottom: 0.32, top: 0.82 },
      { z: 0.28, width: 0.94, bottom: 0.32, top: 0.83 },
      { z: 1.25, width: 0.98, bottom: 0.33, top: 0.89 },
      { z: 1.88, width: 0.91, bottom: 0.35, top: 0.79 },
      { z: 2.12, width: 0.75, bottom: 0.39, top: 0.68 },
    ],
    bodyProfile,
    paint,
    "sculpted body shell",
  );

  // Cabin silhouette is formed from angled glass surfaces rather than a box.
  polygon(
    [
      [-0.71, 0.92, 0.72],
      [0.71, 0.92, 0.72],
      [0.53, 1.43, 0.22],
      [-0.53, 1.43, 0.22],
    ],
    glass,
    "wraparound windshield",
  );
  polygon(
    [
      [-0.53, 1.43, -0.56],
      [0.53, 1.43, -0.56],
      [0.68, 0.91, -0.86],
      [-0.68, 0.91, -0.86],
    ],
    glass,
    "rear windscreen",
  );
  polygon(
    [
      [-0.53, 1.43, 0.22],
      [0.53, 1.43, 0.22],
      [0.49, 1.47, -0.56],
      [-0.49, 1.47, -0.56],
    ],
    paintDark,
    "floating roof",
  );

  for (const side of [-1, 1]) {
    const x = side;
    polygon(
      [
        [x * 0.88, 0.91, 0.66],
        [x * 0.59, 1.38, 0.21],
        [x * 0.48, 1.4, -0.14],
        [x * 0.69, 0.91, -0.67],
      ],
      glass,
      `front side glass ${side}`,
    );
    polygon(
      [
        [x * 0.69, 0.91, -0.73],
        [x * 0.48, 1.4, -0.2],
        [x * 0.52, 1.37, -0.55],
        [x * 0.72, 0.89, -0.91],
      ],
      glass,
      `rear side glass ${side}`,
    );
    addTube(
      [
        [side * 0.71, 0.9, 0.71],
        [side * 0.59, 1.2, 0.43],
        [side * 0.53, 1.43, 0.22],
        [side * 0.5, 1.47, -0.55],
        [side * 0.69, 0.9, -0.88],
      ],
      0.035,
      paint,
      root,
      28,
    );
    addTube(
      [
        [side * 0.7, 0.92, -0.69],
        [side * 0.49, 1.4, -0.18],
        [side * 0.53, 1.37, -0.56],
        [side * 0.73, 0.9, -0.91],
      ],
      0.024,
      trim,
      root,
      18,
    );
  }

  // Interior pieces sit below the glazing and read through the cabin.
  addBox(1.34, 0.12, 0.34, interiorMaterial, [0, 0.91, 0.44], root, "dashboard");
  addBox(1.18, 0.1, 0.26, trim, [0, 0.88, -0.67], root, "rear parcel shelf");
  for (const side of [-1, 1]) {
    const seat = new THREE.Group();
    seat.position.set(side * 0.34, 0.82, -0.12);
    seat.rotation.x = -0.08;
    root.add(seat);
    addBox(0.39, 0.12, 0.38, seatMaterial, [0, 0, 0], seat);
    const back = addBox(0.38, 0.49, 0.13, seatMaterial, [0, 0.27, -0.13], seat);
    back.rotation.x = -0.12;
    addBox(0.08, 0.37, 0.08, trim, [0, 0.11, 0.22], seat, "seat support");
  }
  addTube(
    [
      [-0.37, 0.98, 0.4],
      [-0.18, 1.01, 0.37],
      [0, 1.02, 0.35],
    ],
    0.025,
    trim,
  );
  const steeringWheel = new THREE.Mesh(
    new THREE.TorusGeometry(0.115, 0.018, 6, 14),
    trim,
  );
  steeringWheel.position.set(-0.31, 1.02, 0.34);
  steeringWheel.rotation.x = Math.PI / 2;
  root.add(steeringWheel);

  // Lower aero trim, rocker panels, and bright sill accents.
  addBox(1.76, 0.14, 2.58, paintDark, [0, 0.33, -0.02], root, "undertray");
  for (const side of [-1, 1]) {
    addBox(0.12, 0.16, 1.12, trim, [side * 0.91, 0.39, -0.03], root, "side skirt");
    addBox(0.025, 0.024, 1.0, chrome, [side * 0.976, 0.36, -0.02], root);
  }

  // Wheel-arch lips follow the wheel openings in the body side.
  for (const side of [-1, 1]) {
    for (const axleZ of [-1.36, 1.34]) {
      const archPoints = [];
      for (let i = 0; i <= 16; i += 1) {
        const angle = (Math.PI * i) / 16;
        archPoints.push([
          side * 0.965,
          0.39 + Math.sin(angle) * 0.47,
          axleZ + Math.cos(angle) * 0.47,
        ]);
      }
      addTube(archPoints, 0.034, paintDark, root, 40);
      const insetPoints = archPoints.map(([x, y, z]) => [
        x + side * 0.018,
        y - 0.025,
        z,
      ]);
      addTube(insetPoints, 0.012, chrome, root, 40);
    }
  }

  const wheels = [];
  function makeWheel(side, axleZ, steerable) {
    const steeringPivot = new THREE.Group();
    steeringPivot.position.set(side * 0.86, 0.39, axleZ);
    root.add(steeringPivot);
    const wheel = new THREE.Group();
    steeringPivot.add(wheel);
    wheel.rotation.order = "YXZ";

    const tire = new THREE.Mesh(
      new THREE.TorusGeometry(0.34, 0.105, 10, 28),
      tireMaterial,
    );
    tire.rotation.y = Math.PI / 2;
    wheel.add(tire);
    const sidewall = new THREE.Mesh(
      new THREE.CylinderGeometry(0.337, 0.337, 0.205, 24),
      tireMaterial,
    );
    sidewall.rotation.z = Math.PI / 2;
    wheel.add(sidewall);

    for (const face of [-1, 1]) {
      const faceX = face * 0.112;
      const rim = new THREE.Mesh(
        new THREE.TorusGeometry(0.248, 0.022, 6, 24),
        rimMaterial,
      );
      rim.rotation.y = Math.PI / 2;
      rim.position.x = faceX;
      wheel.add(rim);
      const inner = new THREE.Mesh(
        new THREE.CylinderGeometry(0.215, 0.215, 0.014, 24),
        innerRimMaterial,
      );
      inner.rotation.z = Math.PI / 2;
      inner.position.x = faceX;
      wheel.add(inner);

      for (let spoke = 0; spoke < 5; spoke += 1) {
        const angle = (spoke * Math.PI * 2) / 5 + 0.18;
        const spokeMesh = new THREE.Mesh(
          new THREE.BoxGeometry(0.018, 0.052, 0.205),
          rimMaterial,
        );
        spokeMesh.position.set(
          faceX + face * 0.012,
          Math.sin(angle) * 0.105,
          Math.cos(angle) * 0.105,
        );
        spokeMesh.rotation.x = angle;
        wheel.add(spokeMesh);
      }
      const hub = new THREE.Mesh(
        new THREE.CylinderGeometry(0.072, 0.072, 0.035, 16),
        chrome,
      );
      hub.rotation.z = Math.PI / 2;
      hub.position.x = faceX + face * 0.013;
      wheel.add(hub);
    }

    const brakeDisk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.19, 0.19, 0.014, 20),
      chrome,
    );
    brakeDisk.rotation.z = Math.PI / 2;
    brakeDisk.position.x = -side * 0.065;
    wheel.add(brakeDisk);
    wheels.push({ wheel, steeringPivot, steerable });
  }
  for (const side of [-1, 1]) {
    makeWheel(side, -1.36, false);
    makeWheel(side, 1.34, true);
  }

  // Front fascia and lighting.
  addBox(1.28, 0.18, 0.1, paintDark, [0, 0.48, 2.045], root, "front bumper");
  addBox(0.78, 0.15, 0.045, trim, [0, 0.49, 2.101], root, "front grille");
  addBox(0.42, 0.025, 0.026, chrome, [0, 0.49, 2.128], root, "grille accent");
  for (const side of [-1, 1]) {
    polygon(
      [
        [side * 0.26, 0.72, 1.98],
        [side * 0.77, 0.73, 1.92],
        [side * 0.84, 0.66, 2.015],
        [side * 0.39, 0.64, 2.045],
      ],
      headlightMaterial,
      `front lamp ${side}`,
    );
    addBox(0.23, 0.08, 0.04, paintDark, [side * 0.72, 0.46, 2.04], root);
    addBox(0.46, 0.07, 0.045, taillightMaterial, [side * 0.52, 0.67, -2.015], root);
  }
  addBox(1.55, 0.08, 0.13, paintDark, [0, 0.4, -2.03], root, "rear diffuser");
  addBox(1.15, 0.035, 0.36, paint, [0, 0.87, -1.57], root, "subtle deck lip");
  for (const side of [-1, 1]) {
    const exhaust = new THREE.Mesh(
      new THREE.CylinderGeometry(0.063, 0.07, 0.15, 12),
      chrome,
    );
    exhaust.rotation.x = Math.PI / 2;
    exhaust.position.set(side * 0.55, 0.38, -2.08);
    root.add(exhaust);
  }

  const position = root.position;
  const velocity = new THREE.Vector2();
  let heading = 0;
  let speed = 0;
  const forward = new THREE.Vector2();
  const right = new THREE.Vector2();

  function update(dt, input = {}) {
    const step = Math.min(Math.max(Number.isFinite(dt) ? dt : 0, 0), 0.05);
    const throttle = Boolean(input.forward);
    const brake = Boolean(input.backward);
    const handbrake = Boolean(input.handbrake);
    const steer = (Boolean(input.right) ? 1 : 0) - (Boolean(input.left) ? 1 : 0);

    forward.set(Math.sin(heading), Math.cos(heading));
    right.set(Math.cos(heading), -Math.sin(heading));
    let longitudinal = velocity.dot(forward);
    let lateral = velocity.dot(right);

    if (throttle && !brake) {
      longitudinal += (longitudinal < -0.4 ? 19 : 10.5) * step;
    } else if (brake && !throttle) {
      longitudinal -= (longitudinal > 0.4 ? 17 : 6.2) * step;
    } else {
      longitudinal *= Math.exp(-0.8 * step);
    }

    const maxForward = 25;
    const maxReverse = 8.5;
    longitudinal = THREE.MathUtils.clamp(longitudinal, -maxReverse, maxForward);
    const traction = handbrake ? 1.35 : 10.5;
    lateral += steer * Math.min(Math.abs(longitudinal), 11) * (handbrake ? 0.5 : 0.045) * step;
    lateral *= Math.exp(-traction * step);
    if (Math.abs(longitudinal) < 0.03) longitudinal = 0;
    if (Math.abs(lateral) < 0.025) lateral = 0;

    const speedFactor = THREE.MathUtils.clamp(Math.abs(longitudinal) / 5.2, 0, 1);
    const direction = longitudinal < -0.1 ? -1 : 1;
    const yawRate =
      steer *
      speedFactor *
      direction *
      (handbrake ? 1.55 : 1.24) *
      (0.72 + Math.min(Math.abs(lateral), 7) * 0.045);
    heading += yawRate * step;

    forward.set(Math.sin(heading), Math.cos(heading));
    right.set(Math.cos(heading), -Math.sin(heading));
    velocity.set(
      forward.x * longitudinal + right.x * lateral,
      forward.y * longitudinal + right.y * lateral,
    );
    position.x += velocity.x * step;
    position.z += velocity.y * step;
    root.rotation.y = heading;
    speed = longitudinal;

    const wheelSpin = (longitudinal * step) / 0.34;
    for (const item of wheels) {
      item.wheel.rotation.x += wheelSpin;
      item.steeringPivot.rotation.y = item.steerable ? steer * 0.38 * speedFactor : 0;
    }
  }

  function dispose() {
    const geometries = new Set();
    const materials = new Set();
    root.traverse((object) => {
      if (object.geometry) geometries.add(object.geometry);
      if (Array.isArray(object.material)) {
        for (const material of object.material) materials.add(material);
      } else if (object.material) {
        materials.add(object.material);
      }
    });
    for (const geometry of geometries) geometry.dispose();
    for (const material of materials) material.dispose();
    root.removeFromParent();
  }

  return {
    root,
    position,
    get heading() {
      return heading;
    },
    get speed() {
      return speed;
    },
    update,
    dispose,
  };
}
