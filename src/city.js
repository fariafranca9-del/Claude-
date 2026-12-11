const EARTH_RADIUS_METERS = 6371008.8;
const DEFAULT_CENTER = { lat: 25.7617, lon: -80.1918 };
const OVERPASS_ENDPOINTS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
];

const ROAD_TYPES = {
  motorway: { width: 18, color: 0x343b40, sidewalk: false },
  trunk: { width: 15, color: 0x394147, sidewalk: false },
  primary: { width: 12, color: 0x41494e, sidewalk: true },
  secondary: { width: 9, color: 0x454c50, sidewalk: true },
  tertiary: { width: 7, color: 0x4a5053, sidewalk: true },
  residential: { width: 5.5, color: 0x505659, sidewalk: true },
  living_street: { width: 5, color: 0x585d5e, sidewalk: true },
  unclassified: { width: 5, color: 0x505659, sidewalk: true },
  pedestrian: { width: 4, color: 0x64645e, sidewalk: false },
  service: { width: 3.5, color: 0x515659, sidewalk: false },
  footway: { width: 1.6, color: 0x666762, sidewalk: false },
  cycleway: { width: 2.2, color: 0x555c5b, sidewalk: false },
  path: { width: 1.5, color: 0x666762, sidewalk: false },
};

const BUILDING_COLORS = [
  0xc98e68, 0xd5b18a, 0xb98d78, 0xe0c49d, 0xb7b2a1,
  0x8eaaa8, 0xd8d4c8, 0x9b7667, 0xc5a67c, 0x8f9b9a,
];

function finiteNumber(value) {
  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function deterministicRandom(seed) {
  let value = seed >>> 0;
  return () => {
    value = (value * 1664525 + 1013904223) >>> 0;
    return value / 0x100000000;
  };
}

function createOfflineMapElements(radiusMeters, worldToGeo) {
  const elements = [];
  let nodeId = 1;
  let wayId = 1;
  const blockSize = 152;
  const usableRadius = radiusMeters * 0.96;
  const random = deterministicRandom(0x4d49414d);
  const addWay = (coordinates, tags) => {
    const refs = [];
    for (const [x, z] of coordinates) {
      const geo = worldToGeo(x, z);
      const id = nodeId++;
      refs.push(id);
      elements.push({ type: "node", id, lat: geo.lat, lon: geo.lon });
    }
    elements.push({ type: "way", id: wayId++, nodes: refs, tags });
  };

  const streetCount = Math.ceil(usableRadius / blockSize);
  for (let index = -streetCount; index <= streetCount; index += 1) {
    const offset = index * blockSize;
    const kind = index % 12 === 0 ? "primary" : index % 4 === 0 ? "secondary" : "residential";
    addWay([[-usableRadius, offset], [usableRadius, offset]], { highway: kind, name: `Offline Street ${index + streetCount + 1}` });
    addWay([[offset, -usableRadius], [offset, usableRadius]], { highway: kind, name: `Offline Avenue ${index + streetCount + 1}` });
  }

  for (let ix = -streetCount; ix < streetCount; ix += 1) {
    for (let iz = -streetCount; iz < streetCount; iz += 1) {
      const x = (ix + 0.5) * blockSize;
      const z = (iz + 0.5) * blockSize;
      const distance = Math.hypot(x, z);
      if (distance > usableRadius || random() < 0.13) continue;
      const downtownFactor = Math.max(0, 1 - distance / 1900);
      const width = 48 + random() * 58;
      const depth = 46 + random() * 62;
      const insetX = (blockSize - width) * (0.25 + random() * 0.5);
      const insetZ = (blockSize - depth) * (0.25 + random() * 0.5);
      const left = ix * blockSize + insetX;
      const top = iz * blockSize + insetZ;
      const corners = [
        [left, top],
        [left + width, top],
        [left + width, top + depth],
        [left, top + depth],
        [left, top],
      ];
      const levels = Math.max(1, Math.round(1 + random() * (2 + downtownFactor * 28)));
      const kind = downtownFactor > 0.55
        ? (random() < 0.72 ? "commercial" : "apartments")
        : (random() < 0.28 ? "house" : "apartments");
      addWay(corners, { building: kind, "building:levels": String(levels) });
      if (downtownFactor > 0.3 && random() < 0.28) {
        const secondWidth = 28 + random() * 35;
        const secondDepth = 28 + random() * 35;
        const secondX = ix * blockSize + blockSize - secondWidth - 12;
        const secondZ = iz * blockSize + blockSize - secondDepth - 12;
        addWay([
          [secondX, secondZ],
          [secondX + secondWidth, secondZ],
          [secondX + secondWidth, secondZ + secondDepth],
          [secondX, secondZ + secondDepth],
          [secondX, secondZ],
        ], { building: "retail", "building:levels": String(2 + Math.floor(random() * 5)) });
      }
    }
  }

  return elements;
}

function waySeed(id) {
  let hash = 2166136261;
  const text = String(id);
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function signedArea(points) {
  let area = 0;
  for (let i = 0; i < points.length; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    area += a.x * b.z - b.x * a.z;
  }
  return area / 2;
}

function addTriangle(target, a, b, c) {
  target.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
}

function makeGeometry(THREE, positions) {
  if (!positions.length) return null;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

function addQuad(target, a, b, c, d) {
  addTriangle(target, a, b, c);
  addTriangle(target, a, c, d);
}

function appendRoadQuad(target, a, b, halfWidth, y) {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const length = Math.hypot(dx, dz);
  if (length < 0.01) return;
  const px = (-dz / length) * halfWidth;
  const pz = (dx / length) * halfWidth;
  const leftA = { x: a.x + px, y, z: a.z + pz };
  const rightA = { x: a.x - px, y, z: a.z - pz };
  const rightB = { x: b.x - px, y, z: b.z - pz };
  const leftB = { x: b.x + px, y, z: b.z + pz };
  addQuad(target, leftA, rightA, rightB, leftB);
}

function addSidewalkQuads(target, a, b, halfWidth) {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const length = Math.hypot(dx, dz);
  if (length < 0.01) return;
  const px = -dz / length;
  const pz = dx / length;
  const inner = halfWidth + 0.8;
  const outer = inner + 1.5;
  for (const sign of [-1, 1]) {
    const p0 = { x: a.x + px * inner * sign, y: 0.11, z: a.z + pz * inner * sign };
    const p1 = { x: b.x + px * inner * sign, y: 0.11, z: b.z + pz * inner * sign };
    const p2 = { x: b.x + px * outer * sign, y: 0.11, z: b.z + pz * outer * sign };
    const p3 = { x: a.x + px * outer * sign, y: 0.11, z: a.z + pz * outer * sign };
    addQuad(target, p0, p1, p2, p3);
  }
}

function addDashes(target, a, b, halfWidth, random) {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const length = Math.hypot(dx, dz);
  if (length < 24) return;
  const dashLength = 5;
  const spacing = 15;
  const offset = random() * 4;
  for (let start = offset; start + dashLength < length; start += spacing) {
    const t0 = start / length;
    const t1 = (start + dashLength) / length;
    const p0 = { x: a.x + dx * t0, z: a.z + dz * t0 };
    const p1 = { x: a.x + dx * t1, z: a.z + dz * t1 };
    appendRoadQuad(target, p0, p1, Math.min(0.11, halfWidth * 0.04), 0.035);
  }
}

function normalizedBuildingHeight(tags, random) {
  const explicit = finiteNumber(tags.height);
  if (explicit !== null && explicit > 0) return Math.max(3, Math.min(explicit, 180));
  const levels = finiteNumber(tags["building:levels"]);
  if (levels !== null && levels > 0) return Math.max(3, Math.min(levels * 3.2, 150));

  const kind = String(tags.building || "").toLowerCase();
  let base = 8 + random() * 12;
  if (/apartments|hotel|commercial|office|retail/.test(kind)) base = 18 + random() * 46;
  else if (/industrial|warehouse/.test(kind)) base = 7 + random() * 9;
  else if (/house|detached|residential|terrace|semidetached/.test(kind)) base = 5 + random() * 5;
  if (random() < 0.08) base += 20 + random() * 40;
  return base;
}

function addBuildingGeometry(THREE, target, windowTargets, ring, height, random, windowBudget) {
  const contour = ring.map((point) => new THREE.Vector2(point.x, point.z));
  const triangles = THREE.ShapeUtils.triangulateShape(contour, []);
  const baseY = 0.16;
  const roofY = baseY + height;
  const centerX = ring.reduce((sum, point) => sum + point.x, 0) / ring.length;
  const centerZ = ring.reduce((sum, point) => sum + point.z, 0) / ring.length;
  let windowCount = 0;
  for (let i = 0; i < ring.length; i += 1) {
    const a = ring[i];
    const b = ring[(i + 1) % ring.length];
    const lowerA = { x: a.x, y: baseY, z: a.z };
    const lowerB = { x: b.x, y: baseY, z: b.z };
    const upperB = { x: b.x, y: roofY, z: b.z };
    const upperA = { x: a.x, y: roofY, z: a.z };
    addQuad(target, lowerA, lowerB, upperB, upperA);

    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const edgeLength = Math.hypot(dx, dz);
    const columns = Math.min(12, Math.floor(edgeLength / 6));
    const rows = Math.min(24, Math.floor((height - 2.1) / 3.2));
    if (columns < 1 || rows < 1 || windowCount >= windowBudget) continue;
    const tangentX = dx / edgeLength;
    const tangentZ = dz / edgeLength;
    const middleX = (a.x + b.x) / 2;
    const middleZ = (a.z + b.z) / 2;
    const outwardLength = Math.hypot(middleX - centerX, middleZ - centerZ) || 1;
    const outwardX = (middleX - centerX) / outwardLength;
    const outwardZ = (middleZ - centerZ) / outwardLength;
    const windowWidth = Math.min(1.7, edgeLength / (columns + 1) * 0.46);
    for (let row = 0; row < rows && windowCount < windowBudget; row += 1) {
      const bottomY = baseY + 1.25 + row * 3.2;
      const topY = bottomY + 1.45;
      if (topY >= roofY - 0.25) continue;
      for (let column = 0; column < columns && windowCount < windowBudget; column += 1) {
        const along = (column + 1) / (columns + 1);
        const centerWindowX = a.x + dx * along;
        const centerWindowZ = a.z + dz * along;
        const halfWidth = windowWidth / 2;
        const p0 = { x: centerWindowX - tangentX * halfWidth + outwardX * 0.025, y: bottomY, z: centerWindowZ - tangentZ * halfWidth + outwardZ * 0.025 };
        const p1 = { x: centerWindowX + tangentX * halfWidth + outwardX * 0.025, y: bottomY, z: centerWindowZ + tangentZ * halfWidth + outwardZ * 0.025 };
        const p2 = { x: p1.x, y: topY, z: p1.z };
        const p3 = { x: p0.x, y: topY, z: p0.z };
        addQuad(random() < 0.075 ? windowTargets.warm : windowTargets.cool, p0, p1, p2, p3);
        windowCount += 1;
      }
    }
  }

  for (const face of triangles) {
    let b = ring[face[1]];
    let c = ring[face[2]];
    const a = ring[face[0]];
    const crossY = (b.z - a.z) * (c.x - a.x) - (b.x - a.x) * (c.z - a.z);
    if (crossY < 0) [b, c] = [c, b];
    addTriangle(
      target,
      { x: a.x, y: roofY, z: a.z },
      { x: b.x, y: roofY, z: b.z },
      { x: c.x, y: roofY, z: c.z },
    );
  }
  return windowCount;
}

function addPalmGeometry(trunk, leaves, x, z, random) {
  const height = 5.5 + random() * 2.5;
  const leanX = (random() - 0.5) * 0.8;
  const leanZ = (random() - 0.5) * 0.8;
  const sides = 6;
  const radius = 0.18;
  const base = { x, y: 0.14, z };
  const top = { x: x + leanX, y: 0.14 + height, z: z + leanZ };
  for (let i = 0; i < sides; i += 1) {
    const a0 = (i / sides) * Math.PI * 2;
    const a1 = ((i + 1) / sides) * Math.PI * 2;
    const low0 = { x: x + Math.cos(a0) * radius, y: base.y, z: z + Math.sin(a0) * radius };
    const low1 = { x: x + Math.cos(a1) * radius, y: base.y, z: z + Math.sin(a1) * radius };
    const high0 = { x: top.x + Math.cos(a0) * radius * 0.45, y: top.y - 0.3, z: top.z + Math.sin(a0) * radius * 0.45 };
    const high1 = { x: top.x + Math.cos(a1) * radius * 0.45, y: top.y - 0.3, z: top.z + Math.sin(a1) * radius * 0.45 };
    addQuad(trunk, low0, low1, high1, high0);
  }

  const frondCount = 8;
  for (let i = 0; i < frondCount; i += 1) {
    const angle = (i / frondCount) * Math.PI * 2 + random() * 0.3;
    const length = 2.5 + random() * 1.7;
    const sideX = -Math.sin(angle);
    const sideZ = Math.cos(angle);
    const steps = 4;
    for (let step = 0; step < steps; step += 1) {
      const t0 = step / steps;
      const t1 = (step + 1) / steps;
      const curve = (t) => ({
        x: top.x + Math.cos(angle) * length * t,
        y: top.y - 0.2 - 1.7 * t * t,
        z: top.z + Math.sin(angle) * length * t,
      });
      const p0 = curve(t0);
      const p1 = curve(t1);
      const width0 = 0.42 * (1 - t0) + 0.04;
      const width1 = 0.42 * (1 - t1) + 0.02;
      const a = { x: p0.x + sideX * width0, y: p0.y, z: p0.z + sideZ * width0 };
      const b = { x: p0.x - sideX * width0, y: p0.y, z: p0.z - sideZ * width0 };
      const c = { x: p1.x - sideX * width1, y: p1.y, z: p1.z - sideZ * width1 };
      const d = { x: p1.x + sideX * width1, y: p1.y, z: p1.z + sideZ * width1 };
      addQuad(leaves, a, b, c, d);
    }
  }
}

function makeErrorCard(THREE, message) {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 384;
  const context = canvas.getContext("2d");
  if (!context) return null;
  context.fillStyle = "rgba(25, 30, 34, 0.94)";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.strokeStyle = "#ef765d";
  context.lineWidth = 12;
  context.strokeRect(8, 8, canvas.width - 16, canvas.height - 16);
  context.fillStyle = "#ff947d";
  context.font = "bold 46px sans-serif";
  context.fillText("CITY DATA UNAVAILABLE", 44, 94);
  context.fillStyle = "#f4f1e8";
  context.font = "28px sans-serif";
  const words = String(message).split(/\s+/);
  let line = "";
  let y = 154;
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (context.measureText(candidate).width > canvas.width - 88 && line) {
      context.fillText(line, 44, y);
      line = word;
      y += 42;
    } else {
      line = candidate;
    }
  }
  if (line && y < canvas.height - 20) context.fillText(line, 44, y);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace || texture.colorSpace;
  const material = new THREE.MeshBasicMaterial({ map: texture, transparent: true, side: THREE.DoubleSide });
  const geometry = new THREE.PlaneGeometry(90, 34);
  const card = new THREE.Mesh(geometry, material);
  card.position.set(0, 30, -35);
  card.renderOrder = 1000;
  return { card, geometry, material, texture };
}

/**
 * Fetch and build a meter-scale city from OpenStreetMap ways in a bounded area.
 * The returned handle is available immediately; await handle.ready for the map.
 */
export async function createCity(THREE, scene, options = {}) {
  if (!THREE || !scene) throw new TypeError("createCity requires a Three.js namespace and a scene.");
  const center = options.center || DEFAULT_CENTER;
  const latitude = finiteNumber(center.lat);
  const longitude = finiteNumber(center.lon);
  if (latitude === null || longitude === null || Math.abs(latitude) > 85 || Math.abs(longitude) > 180) {
    throw new TypeError("options.center must contain a valid { lat, lon } coordinate.");
  }
  const radiusMeters = finiteNumber(options.radiusMeters) || 5000;
  if (radiusMeters <= 0 || radiusMeters > 20000) {
    throw new RangeError("options.radiusMeters must be greater than 0 and no more than 20000 meters.");
  }

  const metersPerDegreeLat = (Math.PI / 180) * EARTH_RADIUS_METERS;
  const metersPerDegreeLon = metersPerDegreeLat * Math.cos((latitude * Math.PI) / 180);
  const geoToWorld = (lat, lon) => ({
    x: ((lon - longitude) * Math.PI / 180) * EARTH_RADIUS_METERS * Math.cos((latitude * Math.PI) / 180),
    z: -((lat - latitude) * Math.PI / 180) * EARTH_RADIUS_METERS,
  });
  const worldToGeo = (x, z) => ({
    lat: latitude - z / metersPerDegreeLat,
    lon: longitude + x / metersPerDegreeLon,
  });
  const halfLat = radiusMeters / metersPerDegreeLat;
  const halfLon = radiusMeters / metersPerDegreeLon;
  const bounds = {
    north: latitude + halfLat,
    south: latitude - halfLat,
    east: longitude + halfLon,
    west: longitude - halfLon,
    minX: -radiusMeters,
    maxX: radiusMeters,
    minZ: -radiusMeters,
    maxZ: radiusMeters,
    radiusMeters,
  };

  const controller = new AbortController();
  const owned = new Set();
  const geometries = new Set();
  const materials = new Set();
  const textures = new Set();
  let offline = false;
  let mapRoads = [];
  let disposed = false;
  let errorState = null;
  const progress = (phase, detail, fraction) => {
    if (typeof options.onProgress === "function") {
      options.onProgress({ phase, detail, progress: fraction });
    }
  };

  const ownMesh = (geometry, material, name) => {
    if (!geometry) return;
    geometries.add(geometry);
    materials.add(material);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    scene.add(mesh);
    owned.add(mesh);
  };

  const setError = (error) => {
    if (disposed || errorState) return;
    const message = error instanceof Error ? error.message : String(error);
    const card = makeErrorCard(THREE, message);
    if (card) {
      errorState = card;
      geometries.add(card.geometry);
      materials.add(card.material);
      if (card.texture) textures.add(card.texture);
      scene.add(card.card);
      owned.add(card.card);
    } else {
      const geometry = new THREE.BoxGeometry(28, 12, 2);
      const material = new THREE.MeshBasicMaterial({ color: 0xc94736 });
      const marker = new THREE.Mesh(geometry, material);
      marker.name = "city-data-error";
      marker.position.set(0, 8, -20);
      scene.add(marker);
      owned.add(marker);
      geometries.add(geometry);
      materials.add(material);
      errorState = { card: marker, geometry, material };
    }
  };

  const dispose = () => {
    if (disposed) return;
    disposed = true;
    controller.abort();
    for (const object of owned) scene.remove(object);
    for (const geometry of geometries) geometry.dispose();
    for (const material of materials) material.dispose();
    for (const texture of textures) texture.dispose();
    owned.clear();
    geometries.clear();
    materials.clear();
    textures.clear();
  };

  const fetchMap = async () => {
    const query = `[out:json][timeout:40];(way["highway"](${bounds.south},${bounds.west},${bounds.north},${bounds.east});way["building"](${bounds.south},${bounds.west},${bounds.north},${bounds.east}););out body;>;out skel qt;`;
    const timeout = setTimeout(() => controller.abort(), 55000);
    let lastError;
    try {
      for (const endpoint of OVERPASS_ENDPOINTS) {
        try {
          const response = await fetch(endpoint, {
            method: "POST",
            headers: { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8" },
            body: new URLSearchParams({ data: query }),
            signal: controller.signal,
          });
          if (!response.ok) throw new Error(`OpenStreetMap Overpass returned HTTP ${response.status}.`);
          const data = await response.json();
          if (!data || !Array.isArray(data.elements)) {
            throw new Error("OpenStreetMap Overpass returned an invalid map response.");
          }
          return data.elements;
        } catch (error) {
          lastError = error;
          if (controller.signal.aborted) {
            throw new Error("The OpenStreetMap request timed out or was cancelled. Please try again.");
          }
        }
      }
      const reason = lastError instanceof Error ? lastError.message : "network request failed";
      throw new Error(`Unable to retrieve Miami map data from OpenStreetMap Overpass (${reason}). Check your connection or try again later.`);
    } finally {
      clearTimeout(timeout);
    }
  };

  const buildCity = (elements) => {
    if (disposed) throw new Error("City creation was cancelled.");
    const nodes = new Map();
    const ways = [];
    for (const element of elements) {
      if (element.type === "node") nodes.set(element.id, element);
      else if (element.type === "way") ways.push(element);
    }

    const roadPositions = new Map();
    mapRoads = [];
    const sidewalkPositions = [];
    const markingPositions = [];
    const palmsTrunk = [];
    const palmsLeaves = [];
    const buildingPositions = BUILDING_COLORS.map(() => []);
    const windowPositions = { cool: [], warm: [] };
    let palmCount = 0;
    let buildingCount = 0;
    let totalWindowCount = 0;
    const maxWindowCount = 140000;

    progress("building", "Generating streets, buildings, and street detail", 0.52);
    for (let wayIndex = 0; wayIndex < ways.length; wayIndex += 1) {
      if (disposed) throw new Error("City creation was cancelled.");
      const way = ways[wayIndex];
      const tags = way.tags || {};
      const refs = way.nodes || [];
      const points = [];
      for (const ref of refs) {
        const node = nodes.get(ref);
        if (!node || !Number.isFinite(node.lat) || !Number.isFinite(node.lon)) continue;
        points.push(geoToWorld(node.lat, node.lon));
      }

      if (tags.highway && points.length >= 2) {
        const type = String(tags.highway).split(";")[0];
        const style = ROAD_TYPES[type] || ROAD_TYPES.unclassified;
        const taggedWidth = finiteNumber(tags.width);
        const halfWidth = Math.max(0.6, Math.min((taggedWidth || style.width) / 2, 18));
        const roadColor = style.color;
        if (!roadPositions.has(roadColor)) roadPositions.set(roadColor, []);
        const roadGeometry = roadPositions.get(roadColor);
        const isMapMajor = ["motorway", "trunk", "primary", "secondary", "tertiary"].includes(type);
        if (mapRoads.length < 1800 && (isMapMajor || waySeed(way.id) % 4 === 0)) {
          mapRoads.push({
            type: ["motorway", "trunk", "primary", "secondary"].includes(type) ? "major" : "local",
            points: points.map(({ x, z }) => ({ x, z })),
          });
        }
        const random = deterministicRandom(waySeed(way.id));
        for (let i = 0; i < points.length - 1; i += 1) {
          const a = points[i];
          const b = points[i + 1];
          appendRoadQuad(roadGeometry, a, b, halfWidth, 0.02);
          if (style.sidewalk) addSidewalkQuads(sidewalkPositions, a, b, halfWidth);
          if (["primary", "secondary", "tertiary"].includes(type)) {
            addDashes(markingPositions, a, b, halfWidth, random);
          }
        }

        if (style.sidewalk && ["secondary", "tertiary", "residential", "living_street"].includes(type) && palmCount < 280) {
          const spacing = 62 + random() * 26;
          let distanceToNext = random() * spacing;
          for (let i = 0; i < points.length - 1 && palmCount < 280; i += 1) {
            const a = points[i];
            const b = points[i + 1];
            const dx = b.x - a.x;
            const dz = b.z - a.z;
            const segmentLength = Math.hypot(dx, dz);
            if (segmentLength < 1) continue;
            const px = -dz / segmentLength;
            const pz = dx / segmentLength;
            for (; distanceToNext < segmentLength && palmCount < 280; distanceToNext += spacing) {
              const t = distanceToNext / segmentLength;
              const side = random() < 0.5 ? -1 : 1;
              const x = a.x + dx * t + px * side * (halfWidth + 1.8);
              const z = a.z + dz * t + pz * side * (halfWidth + 1.8);
              if (Math.hypot(x, z) > radiusMeters * 0.98) continue;
              addPalmGeometry(palmsTrunk, palmsLeaves, x, z, random);
              palmCount += 1;
            }
            distanceToNext -= segmentLength;
          }
        }
      }

      if (tags.building && points.length >= 4) {
        if (points[0].x === points[points.length - 1].x && points[0].z === points[points.length - 1].z) {
          points.pop();
        }
        if (points.length < 3) continue;
        const centerX = points.reduce((sum, point) => sum + point.x, 0) / points.length;
        const centerZ = points.reduce((sum, point) => sum + point.z, 0) / points.length;
        if (Math.hypot(centerX, centerZ) > radiusMeters * 1.45) continue;
        const area = Math.abs(signedArea(points));
        if (area < 12 || area > 80000) continue;
        const random = deterministicRandom(waySeed(way.id));
        const colorIndex = Math.floor(random() * buildingPositions.length);
        const height = normalizedBuildingHeight(tags, random);
        totalWindowCount += addBuildingGeometry(
          THREE,
          buildingPositions[colorIndex],
          windowPositions,
          points,
          height,
          random,
          maxWindowCount - totalWindowCount,
        );
        buildingCount += 1;
      }
    }

    if (disposed) throw new Error("City creation was cancelled.");
    for (const [color, positions] of roadPositions) {
      const material = new THREE.MeshStandardMaterial({
        color,
        roughness: 0.96,
        metalness: 0,
        side: THREE.DoubleSide,
      });
      ownMesh(makeGeometry(THREE, positions), material, "city-road");
    }
    ownMesh(
      makeGeometry(THREE, sidewalkPositions),
      new THREE.MeshStandardMaterial({ color: 0x9b998d, roughness: 1, side: THREE.DoubleSide }),
      "city-sidewalks",
    );
    ownMesh(
      makeGeometry(THREE, markingPositions),
      new THREE.MeshBasicMaterial({ color: 0xe6d9a1, side: THREE.DoubleSide }),
      "city-road-markings",
    );

    for (let i = 0; i < buildingPositions.length; i += 1) {
      const material = new THREE.MeshStandardMaterial({
        color: BUILDING_COLORS[i],
        roughness: 0.82,
        metalness: 0.03,
        side: THREE.DoubleSide,
        flatShading: true,
      });
      ownMesh(makeGeometry(THREE, buildingPositions[i]), material, "city-buildings");
    }
    ownMesh(
      makeGeometry(THREE, windowPositions.cool),
      new THREE.MeshStandardMaterial({ color: 0x31535d, roughness: 0.3, metalness: 0.16, emissive: 0x10232a, side: THREE.DoubleSide }),
      "city-window-glass",
    );
    ownMesh(
      makeGeometry(THREE, windowPositions.warm),
      new THREE.MeshStandardMaterial({ color: 0xf1ba78, roughness: 0.4, metalness: 0.05, emissive: 0x7d4326, emissiveIntensity: 0.32, side: THREE.DoubleSide }),
      "city-window-lights",
    );

    ownMesh(
      makeGeometry(THREE, palmsTrunk),
      new THREE.MeshStandardMaterial({ color: 0x76513a, roughness: 1, side: THREE.DoubleSide }),
      "city-palm-trunks",
    );
    ownMesh(
      makeGeometry(THREE, palmsLeaves),
      new THREE.MeshStandardMaterial({ color: 0x377b48, roughness: 0.92, side: THREE.DoubleSide }),
      "city-palm-fronds",
    );
    const source = offline ? "offline Miami layout" : "OpenStreetMap";
    progress("ready", `Loaded ${ways.length.toLocaleString()} ${source} ways, ${buildingCount.toLocaleString()} buildings, ${totalWindowCount.toLocaleString()} windows, and ${palmCount} palms`, 1);
    return { ways: ways.length, buildings: buildingCount, windows: totalWindowCount, palms: palmCount };
  };

  const ready = (async () => {
    try {
      progress("loading", "Requesting real Miami roads and building footprints from OpenStreetMap", 0.05);
      const elements = await fetchMap();
      progress("processing", `Received ${elements.length.toLocaleString()} OpenStreetMap elements`, 0.48);
      return buildCity(elements);
    } catch (error) {
      if (disposed) throw error;
      const usefulError = error instanceof Error ? error : new Error(String(error));
      offline = true;
      progress("offline", "OpenStreetMap is unreachable; generating a clearly marked playable Miami layout", 0.55);
      try {
        const elements = createOfflineMapElements(radiusMeters, worldToGeo);
        const result = buildCity(elements);
        return { ...result, offline: true, sourceError: usefulError.message };
      } catch (fallbackError) {
        setError(fallbackError);
        throw new Error(`OpenStreetMap failed (${usefulError.message}); offline city generation failed (${fallbackError.message}).`);
      }
    }
  })();

  return {
    ready,
    dispose,
    worldToGeo,
    geoToWorld,
    bounds,
    get offline() { return offline; },
    get mapRoads() { return mapRoads; },
  };
}
