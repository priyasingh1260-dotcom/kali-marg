import * as THREE from 'three';

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const ss = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

export function roadCenterX(z) {
  return Math.sin(z * 0.021) * 5.2 + Math.sin(z * 0.052) * 1.2 * ss(-24, -95, z);
}
export function roadSlopeX(z) {
  return Math.cos(z * 0.021) * 5.2 * 0.021;
}
export function colonyRoadPt(t) {
  const x = lerp(roadCenterX(-20) - 7.0, -32, ss(0, 1, t)) - Math.sin(t * Math.PI) * 5.2;
  const z = lerp(-20, -54, t);
  return [x, z];
}

export function getTerrainY(x, z) {
  const rx = roadCenterX(z);
  const dxRoad = Math.abs(x - rx);
  const roadFlat = ss(7.2, 18, dxRoad);
  const eastTown =
    x > 6 && x < 62 && z > -44 && z < 44
      ? ss(62, 50, x) * ss(-44, -30, z) * ss(44, 34, z)
      : 0;
  const westPocket = x > -50 && x < -14 && z > 16 && z < 42 ? 0.9 : 0;
  const flatMask = roadFlat * (1 - eastTown * 0.96) * (1 - westPocket * 0.8);

  let y = 0;
  // Colony Kothi terraced summit (-34, -66)
  const dK = ((x + 34) / 26) ** 2 + ((z + 66) / 22) ** 2;
  const hillK = 14.5 * Math.exp(-dK * 1.25) * roadFlat;
  const kRad = Math.hypot((x + 30) / 18, (z + 65) / 11);
  const kFlat = kRad < 1.0 ? ss(1.0, 0.55, kRad) : 0;
  y = Math.max(y, lerp(hillK, 14.2, kFlat));

  // Radio Tower Ridge (+56, -74)
  const dR = ((x - 56) / 22) ** 2 + ((z + 74) / 20) ** 2;
  y = Math.max(y, 20.0 * Math.exp(-dR * 1.35) * roadFlat);

  // Hidden Lighthouse Bluff (-58, -98)
  const dLh = ((x + 58) / 22) ** 2 + ((z + 98) / 20) ** 2;
  y = Math.max(y, 19.0 * Math.exp(-dLh * 1.35) * roadFlat);

  // Outer forested valley walls
  if (dxRoad > 16) {
    const wall = Math.pow(clamp((dxRoad - 18) / 76, 0, 1.5), 1.55) * 30;
    const rn =
      Math.sin(x * 0.042 + z * 0.025) * 3.4 +
      Math.cos(x * 0.088 - z * 0.064) * 1.6 +
      Math.sin(z * 0.03) * 2.2;
    y = Math.max(y, (wall + Math.max(0, rn)) * flatMask);
  }
  if (z < -76) {
    const nb = ss(-76, -150, z) * 34 * (0.75 + 0.3 * Math.sin(x * 0.048));
    y = Math.max(y, nb * ss(6, 20, dxRoad));
  }
  // Brundles Lake basin (+34, +36)
  const dL = ((x - 34) / 14) ** 2 + ((z - 36) / 11) ** 2;
  if (dL < 1.25 && dxRoad > 14) y = lerp(y, -1.7, ss(1.2, 0.35, dL));

  y += Math.max(0, -z - 42) * 0.038 * (1 - kFlat);
  return y;
}

export function buildTerrainAndRoads(scene, tex) {
  const streetLights = [];
  const haloAnchors = [];

  // 1. Valley Terrain Mesh
  const geo = new THREE.PlaneGeometry(240, 240, 96, 96);
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, 0, -35);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    pos.setY(i, getTerrainY(x, z));
  }
  geo.computeVertexNormals();
  const terrainMat = new THREE.MeshStandardMaterial({
    map: tex.grassMap,
    roughness: 0.94,
    metalness: 0.0,
    color: 0xaab4a2,
  });
  const terrain = new THREE.Mesh(geo, terrainMat);
  terrain.receiveShadow = true;
  scene.add(terrain);

  // 2. Winding Main Damp Asphalt Highway (with Normal + Roughness Puddle Map!)
  const buildStrip = (zStart, zEnd, step, halfW, yOff, mat, uScale = 1, vDiv = 14) => {
    const verts = [], uvs = [], idx = [];
    let row = 0;
    for (let z = zStart; z >= zEnd; z -= step) {
      const x = roadCenterX(z);
      const y = getTerrainY(x, z) + yOff;
      verts.push(x - halfW, y, z, x + halfW, y, z);
      uvs.push(0, z / vDiv, uScale, z / vDiv);
      if (row > 0) {
        const a = (row - 1) * 2, b = a + 1, c = row * 2, d = c + 1;
        idx.push(a, b, d, a, d, c);
      }
      row++;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat);
    m.receiveShadow = true;
    scene.add(m);
    return m;
  };

  const asphaltMat = new THREE.MeshStandardMaterial({
    map: tex.asphaltMap,
    normalMap: tex.asphaltNormal,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughnessMap: tex.asphaltRough,
    roughness: 0.62,
    metalness: 0.14,
  });
  buildStrip(72, -140, 3.0, 4.6, 0.08, asphaltMat);

  // Clean precast sidewalks + B&W Indian kerbstones along town strip
  const swMat = new THREE.MeshStandardMaterial({
    map: tex.sidewalkMap,
    roughness: 0.80,
    metalness: 0.02,
  });
  const kerbMat = new THREE.MeshStandardMaterial({
    map: tex.kerbMap,
    roughness: 0.82,
    metalness: 0.02,
  });
  for (const sd of [-1, 1]) {
    const sV = [], sU = [], sI = [];
    const kV = [], kU = [], kI = [];
    let row = 0;
    for (let z = 48; z >= -48; z -= 3.0) {
      const cx = roadCenterX(z), y = getTerrainY(cx, z) + 0.08;
      const xIn = cx + sd * 4.82, xOut = cx + sd * 7.65;
      sV.push(sd < 0 ? xOut : xIn, y + 0.18, z, sd < 0 ? xIn : xOut, y + 0.18, z);
      sU.push(0, z * 0.35, 1, z * 0.35);
      kV.push(xIn, y, z, xIn, y + 0.20, z);
      kU.push(z * 0.28, 1, z * 0.28, 0);
      if (row > 0) {
        const a = (row - 1) * 2, b = a + 1, c = row * 2, d = c + 1;
        sI.push(a, b, d, a, d, c);
        if (sd < 0) kI.push(a, c, d, a, d, b);
        else kI.push(a, b, d, a, d, c);
      }
      row++;
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.Float32BufferAttribute(sV, 3));
    sg.setAttribute('uv', new THREE.Float32BufferAttribute(sU, 2));
    sg.setIndex(sI);
    sg.computeVertexNormals();
    const sm = new THREE.Mesh(sg, swMat);
    sm.receiveShadow = true;
    scene.add(sm);

    const kg = new THREE.BufferGeometry();
    kg.setAttribute('position', new THREE.Float32BufferAttribute(kV, 3));
    kg.setAttribute('uv', new THREE.Float32BufferAttribute(kU, 2));
    kg.setIndex(kI);
    kg.computeVertexNormals();
    const km = new THREE.Mesh(kg, kerbMat);
    km.receiveShadow = true;
    scene.add(km);
  }

  // Zebra Crosswalk at Town Center
  const stripeMat = new THREE.MeshStandardMaterial({ color: 0xe6e6de, roughness: 0.72 });
  for (let lx = -3.6; lx <= 3.6; lx += 1.2) {
    const s = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.03, 2.4), stripeMat);
    s.position.set(roadCenterX(-4) + lx, getTerrainY(0, -4) + 0.11, -4);
    s.receiveShadow = true;
    scene.add(s);
  }

  // East Town Side Street & Back Residential Loop
  const sideMat = new THREE.MeshStandardMaterial({
    map: tex.roadSideMap,
    normalMap: tex.asphaltNormal,
    normalScale: new THREE.Vector2(0.3, 0.3),
    roughness: 0.56,
    metalness: 0.08,
  });
  const eastLen = 38 - (roadCenterX(-4) + 4.2);
  const eRoad = new THREE.Mesh(new THREE.BoxGeometry(eastLen, 0.08, 6.4), sideMat);
  eRoad.rotation.y = Math.PI / 2;
  eRoad.position.set(roadCenterX(-4) + 4.2 + eastLen / 2, getTerrainY(20, -4) + 0.07, -4);
  eRoad.geometry = new THREE.BoxGeometry(6.4, 0.08, eastLen);
  eRoad.receiveShadow = true;
  scene.add(eRoad);

  const bRoad = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.08, 56), sideMat);
  bRoad.position.set(38, getTerrainY(38, 4) + 0.07, 4);
  bRoad.receiveShadow = true;
  scene.add(bRoad);

  // Winding Colony Kothi Hill Road with stone embankment & steel guardrails
  const dirtMat = new THREE.MeshStandardMaterial({ color: 0x62574b, roughness: 0.92 });
  const skirtMat = new THREE.MeshStandardMaterial({ color: 0x4d4a44, roughness: 0.96 });
  const railMat = new THREE.MeshStandardMaterial({ color: 0xaab0b5, roughness: 0.38, metalness: 0.72 });
  for (let i = 0; i < 24; i++) {
    const [x0, z0] = colonyRoadPt(i / 24);
    const [x1, z1] = colonyRoadPt((i + 1) / 24);
    const y0 = Math.max(getTerrainY(x0 - 2.6, z0), getTerrainY(x0 + 2.6, z0)) + 0.28;
    const y1 = Math.max(getTerrainY(x1 - 2.6, z1), getTerrainY(x1 + 2.6, z1)) + 0.28;
    const dx = x1 - x0, dz = z1 - z0, dy = y1 - y0;
    const len = Math.hypot(dx, dz) + 0.15;
    const seg = new THREE.Mesh(new THREE.BoxGeometry(5.4, 1.8, len), skirtMat);
    seg.position.set((x0 + x1) / 2, (y0 + y1) / 2 - 0.9, (z0 + z1) / 2);
    seg.rotation.order = 'YXZ';
    seg.rotation.y = Math.atan2(dx, dz);
    seg.rotation.x = -Math.atan2(dy, Math.hypot(dx, dz));
    seg.receiveShadow = true;
    seg.castShadow = true;
    scene.add(seg);

    const top = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.08, len), dirtMat);
    top.position.set((x0 + x1) / 2, (y0 + y1) / 2 + 0.04, (z0 + z1) / 2);
    top.rotation.copy(seg.rotation);
    top.receiveShadow = true;
    scene.add(top);

    if (i > 3 && i < 21) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.85, 6), railMat);
      post.position.set(x0 - 2.45, y0 + 0.42, z0);
      post.castShadow = true;
      scene.add(post);
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.22, len), railMat);
      bar.position.set((x0 + x1) / 2 - 2.45, (y0 + y1) / 2 + 0.68, (z0 + z1) / 2);
      bar.rotation.copy(seg.rotation);
      bar.castShadow = true;
      scene.add(bar);
    }
  }

  // Concrete Utility Poles + Sodium Streetlights + Smooth TubeGeometry Catenary Wires!
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x767672, roughness: 0.9 });
  const armMat = new THREE.MeshStandardMaterial({ color: 0x35393d, roughness: 0.6, metalness: 0.5 });
  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xffd796,
    emissive: 0xffaa44,
    emissiveIntensity: 2.2,
    roughness: 0.2,
  });
  const wireMat = new THREE.MeshBasicMaterial({ color: 0x16181a });
  const poleL = [], poleR = [];

  for (let z = 42; z >= -62; z -= 24) {
    const cx = roadCenterX(z);
    for (const [sd, arr] of [[-1, poleL], [1, poleR]]) {
      if (sd > 0 && z >= 22 && z <= 42) continue; // Keep Kali Petrol Pump canopy clear
      const px = cx + sd * 7.2, py = getTerrainY(px, z);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.15, 7.6, 8), poleMat);
      pole.position.set(px, py + 3.8, z);
      pole.castShadow = true;
      scene.add(pole);

      const cross = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.11, 0.13), armMat);
      cross.position.set(px, py + 7.1, z);
      scene.add(cross);

      const arm = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.08, 0.10), armMat);
      arm.position.set(px - sd * 0.8, py + 6.3, z);
      scene.add(arm);

      const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.12, 0.52), bulbMat);
      bulb.position.set(px - sd * 1.4, py + 6.18, z);
      scene.add(bulb);

      streetLights.push({ pos: new THREE.Vector3(px - sd * 1.4, py + 5.9, z), bulb });
      haloAnchors.push({ x: px - sd * 1.4, y: py + 6.15, z, s: 5.2, col: 0xffb866 });
      arr.push(new THREE.Vector3(px, py + 7.1, z));
    }
  }

  // Smooth Catenary Overhead Wires using TubeGeometry + CatmullRomCurve3!
  const addCatenary = (a, b, sag = 0.72) => {
    const mid = a.clone().lerp(b, 0.5);
    mid.y -= sag;
    const curve = new THREE.CatmullRomCurve3([a, mid, b]);
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 14, 0.028, 4, false), wireMat);
    scene.add(tube);
  };
  for (let i = 0; i < poleL.length - 1; i++) {
    addCatenary(poleL[i].clone().add(new THREE.Vector3(-0.48, 0, 0)), poleL[i + 1].clone().add(new THREE.Vector3(-0.48, 0, 0)), 0.78);
    addCatenary(poleL[i].clone().add(new THREE.Vector3(0.48, -0.18, 0)), poleL[i + 1].clone().add(new THREE.Vector3(0.48, -0.18, 0)), 0.62);
  }
  for (let i = 0; i < poleR.length - 1; i++) {
    addCatenary(poleR[i].clone().add(new THREE.Vector3(0.48, 0, 0)), poleR[i + 1].clone().add(new THREE.Vector3(0.48, 0, 0)), 0.78);
    addCatenary(poleR[i].clone().add(new THREE.Vector3(-0.48, -0.18, 0)), poleR[i + 1].clone().add(new THREE.Vector3(-0.48, -0.18, 0)), 0.62);
  }
  if (poleL.length > 2 && poleR.length > 2) {
    addCatenary(poleL[1], poleR[1], 0.85);
    addCatenary(poleL[2], poleR[2], 0.80);
  }

  return { asphaltMat, streetLights, haloAnchors, bulbMat };
}
