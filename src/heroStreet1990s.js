import * as THREE from 'three';
import { seeded } from './textures.js';
import { getTerrainY, roadCenterX } from './terrain.js';

/**
 * Phase 1 Vertical Slice — Authentic 1990s Indian Bazaar Hero Street (z = +14 to -24)
 * Adds period-accurate environmental storytelling without modifying landmarks or navigation:
 * - Stone roadside drainage channels (naali) + slab crossovers + cast-iron manhole covers
 * - Iconic 1990s Yellow STD · ISD · PCO Public Telephone Booth (landline + glass door + bulb)
 * - Gupta Kirana & General Store rolling-shutter shopfront + sacks + crates + milk canisters
 * - Vintage black Indian roadster bicycle leaning near Chai & Diner
 * - Classic red cylindrical Indian Post Box (Dak Dibba) near Police Chowki corner
 * - Bus Stop PWD timetable board + retro 1990s wall handbills (no QR, no phones)
 * - Tea stall counter props (kettle, stove, wooden benches, vintage soda crate)
 * - Roadside mossy fern tufts, fallen leaf decals, bougainvillea pots & extra cable-TV wire sag
 */
export function buildHeroStreet1990s(scene, tex, haloAnchors) {
  const rng = seeded(1994);
  const heroEmissiveMats = [];

  const woodDarkMat = new THREE.MeshStandardMaterial({ color: 0x4b3120, roughness: 0.88 });
  const woodAgedMat = new THREE.MeshStandardMaterial({ color: 0x6e4e34, roughness: 0.85 });
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x222528, roughness: 0.58, metalness: 0.72 });
  const rustIronMat = new THREE.MeshStandardMaterial({ color: 0x4a3126, roughness: 0.78, metalness: 0.52 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xb8964c, roughness: 0.36, metalness: 0.82 });
  const aluMat = new THREE.MeshStandardMaterial({ color: 0xb9bec2, roughness: 0.34, metalness: 0.78 });
  const drainMat = new THREE.MeshStandardMaterial({
    map: tex.stoneDrainMap,
    roughness: 0.84,
    metalness: 0.05,
  });
  const tinMat = new THREE.MeshStandardMaterial({
    map: tex.tinMap,
    normalMap: tex.tinNormal,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughness: 0.68,
    metalness: 0.45,
  });
  const shutterMat = new THREE.MeshStandardMaterial({
    map: tex.shutterMap,
    normalMap: tex.shutterNormal,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughness: 0.56,
    metalness: 0.62,
  });
  const leafDecalMat = new THREE.MeshStandardMaterial({
    map: tex.leafDecalMap,
    transparent: true,
    roughness: 0.88,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  const posterMat = new THREE.MeshStandardMaterial({
    map: tex.posterStripMap,
    transparent: true,
    roughness: 0.9,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const warmBulbMat = new THREE.MeshStandardMaterial({
    color: 0xffe6b0,
    emissive: 0xffaa3d,
    emissiveIntensity: 2.2,
    roughness: 0.16,
  });
  heroEmissiveMats.push(warmBulbMat);

  // 1. Roadside Stone Drainage Channels (Naali) + Cast-Iron Manhole Covers (Hero Stretch z=+16 to -26)
  for (const sd of [-1, 1]) {
    const verts = [], uvs = [], idx = [];
    let row = 0;
    for (let z = 16; z >= -26; z -= 2.0) {
      const cx = roadCenterX(z);
      const y = getTerrainY(cx, z) + 0.095;
      const xIn = cx + sd * 4.22;
      const xOut = cx + sd * 4.82;
      verts.push(sd < 0 ? xOut : xIn, y, z, sd < 0 ? xIn : xOut, y, z);
      uvs.push(0, z * 0.25, 1, z * 0.25);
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
    const naali = new THREE.Mesh(g, drainMat);
    naali.receiveShadow = true;
    scene.add(naali);
  }

  // 4 rusted cast-iron manhole covers flush on highway
  for (const [mz, offsetX] of [[10, 1.3], [-1, -1.6], [-11, 1.8], [-20, -1.1]]) {
    const mx = roadCenterX(mz) + offsetX;
    const my = getTerrainY(mx, mz) + 0.105;
    const mh = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.44, 0.03, 14), rustIronMat);
    mh.position.set(mx, my, mz);
    mh.receiveShadow = true;
    scene.add(mh);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.39, 0.025, 6, 14), ironMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(mx, my + 0.015, mz);
    scene.add(rim);
  }

  // 2. Iconic 1990s Yellow STD · ISD · PCO Public Telephone Booth (beside Chai & Diner)
  const pcoZ = -6.0;
  const pcoX = roadCenterX(pcoZ) - 9.2;
  const pcoY = getTerrainY(pcoX, pcoZ) + 0.16;
  const pco = new THREE.Group();
  pco.position.set(pcoX, pcoY, pcoZ);
  pco.rotation.y = Math.PI / 2; // Facing highway!

  const yellowMat = new THREE.MeshStandardMaterial({ color: 0xdba928, roughness: 0.56, metalness: 0.12 });
  const boothBase = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.16, 1.4), new THREE.MeshStandardMaterial({ color: 0x5c5b55, roughness: 0.9 }));
  boothBase.position.y = 0.08; boothBase.receiveShadow = true; pco.add(boothBase);
  const boothBack = new THREE.Mesh(new THREE.BoxGeometry(1.48, 2.28, 0.12), yellowMat);
  boothBack.position.set(0, 1.3, -0.62); boothBack.castShadow = true; boothBack.receiveShadow = true; pco.add(boothBack);
  for (const sx of [-0.68, 0.68]) {
    const side = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.28, 1.32), yellowMat);
    side.position.set(sx, 1.3, 0); side.castShadow = true; pco.add(side);
  }
  const boothRoof = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.16, 1.56), tinMat);
  boothRoof.position.set(0, 2.50, 0.04); boothRoof.rotation.x = 0.08; boothRoof.castShadow = true; pco.add(boothRoof);
  // Recessed glass front door panel
  const glassMat = new THREE.MeshPhysicalMaterial({ color: 0xa6c0c4, roughness: 0.15, transparent: true, opacity: 0.42 });
  const frontGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.16, 1.75), glassMat);
  frontGlass.position.set(0, 1.38, 0.60); pco.add(frontGlass);
  const doorBar = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.10, 0.08), yellowMat);
  doorBar.position.set(0, 1.05, 0.61); pco.add(doorBar);
  // Interior desk + 1990s landline telephone silhouette + warm bulb
  const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.07, 0.46), woodDarkMat);
  shelf.position.set(0, 1.08, -0.34); pco.add(shelf);
  const phoneBody = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.13, 0.24), new THREE.MeshStandardMaterial({ color: 0x9b2820, roughness: 0.4 }));
  phoneBody.position.set(0, 1.18, -0.34); pco.add(phoneBody);
  const pcoBulb = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), warmBulbMat);
  pcoBulb.position.set(0, 2.26, 0.08); pco.add(pcoBulb);
  // Iconic yellow STD · ISD · PCO fascia signboard
  const pcoSignMat = new THREE.MeshStandardMaterial({
    map: tex.signs.pco,
    emissiveMap: tex.signs.pco,
    emissive: 0xffffff,
    emissiveIntensity: 0.22,
    roughness: 0.46,
  });
  const pcoSign = new THREE.Mesh(new THREE.PlaneGeometry(1.66, 0.42), pcoSignMat);
  pcoSign.position.set(0, 2.74, 0.72); pco.add(pcoSign);
  const pcoSignBack = new THREE.Mesh(new THREE.BoxGeometry(1.70, 0.46, 0.10), ironMat);
  pcoSignBack.position.set(0, 2.74, 0.66); pco.add(pcoSignBack);

  scene.add(pco);
  haloAnchors.push({ x: pcoX + 0.6, y: pcoY + 2.2, z: pcoZ, s: 3.4, col: 0xffd166 });

  // 3. Gupta Kirana & General Store Rolling-Shutter Shopfront (attached roadside front at z=+6)
  const kZ = 6.0;
  const kX = roadCenterX(kZ) - 10.6;
  const kY = getTerrainY(kX, kZ) + 0.25;
  const kirana = new THREE.Group();
  kirana.position.set(kX, kY, kZ);
  kirana.rotation.y = Math.PI / 2;

  const shutter = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 2.55), shutterMat);
  shutter.position.set(0, 1.55, 0.08);
  kirana.add(shutter);
  const kAwning = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.10, 1.5), tinMat);
  kAwning.position.set(0, 2.98, 0.72); kAwning.rotation.x = 0.22; kAwning.castShadow = true; kirana.add(kAwning);
  const kSignMat = new THREE.MeshStandardMaterial({
    map: tex.signs.kirana,
    emissiveMap: tex.signs.kirana,
    emissive: 0xffffff,
    emissiveIntensity: 0.10,
    roughness: 0.56,
  });
  const kSign = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 0.92), kSignMat);
  kSign.position.set(0, 3.56, 0.16); kirana.add(kSign);

  // Gunny rice sacks + wooden crate + steel milk canisters
  const sackMat = new THREE.MeshStandardMaterial({ color: 0x8f7752, roughness: 0.95 });
  for (const [sx, sy, sz] of [[-1.4, 0.42, 0.56], [-1.0, 0.36, 0.72], [-1.25, 0.78, 0.62]]) {
    const sack = new THREE.Mesh(new THREE.SphereGeometry(0.32, 9, 7), sackMat);
    sack.scale.set(0.95, 1.25, 0.85); sack.position.set(sx, sy, sz); sack.castShadow = true; kirana.add(sack);
  }
  const crate = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.46, 0.62), woodAgedMat);
  crate.position.set(1.28, 0.46, 0.66); crate.castShadow = true; kirana.add(crate);
  for (const [mx, mz] of [[1.95, 0.55], [2.28, 0.72]]) {
    const can = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.17, 0.52, 10), aluMat);
    can.position.set(mx, 0.52, mz); can.castShadow = true; kirana.add(can);
  }
  scene.add(kirana);

  // 4. Himalaya Medical Hall board & rolling shutter on East Side opposite Diner (z=+4)
  const medZ = 4.0;
  const medX = roadCenterX(medZ) + 10.7;
  const medY = getTerrainY(medX, medZ) + 0.25;
  const medSignMat = new THREE.MeshStandardMaterial({
    map: tex.signs.medical,
    emissiveMap: tex.signs.medical,
    emissive: 0xffffff,
    emissiveIntensity: 0.12,
    roughness: 0.54,
  });
  const medSign = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 0.86), medSignMat);
  medSign.position.set(medX, medY + 3.45, medZ);
  medSign.rotation.y = -Math.PI / 2;
  scene.add(medSign);
  const medShut = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 2.3), shutterMat);
  medShut.position.set(medX + 0.12, medY + 1.5, medZ);
  medShut.rotation.y = -Math.PI / 2;
  scene.add(medShut);

  // 5. Classic 1990s Chai & Diner Street Props (kettle counter, benches, vintage red soda crate)
  const dX = roadCenterX(-12) - 9.4;
  const dY = getTerrainY(dX, -12) + 0.24;
  const counter = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.92, 2.8), woodDarkMat);
  counter.position.set(dX, dY + 0.46, -12.0); counter.castShadow = true; counter.receiveShadow = true; scene.add(counter);
  const counterTop = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.06, 2.9), aluMat);
  counterTop.position.set(dX, dY + 0.94, -12.0); scene.add(counterTop);
  // Aluminum tea kettle + stove pot
  const kettle = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.21, 0.28, 12), aluMat);
  kettle.position.set(dX + 0.05, dY + 1.12, -11.4); kettle.castShadow = true; scene.add(kettle);
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.20, 0.22, 12), brassMat);
  pot.position.set(dX - 0.05, dY + 1.09, -12.2); scene.add(pot);
  // Vintage red wooden soda crate beside stall
  const sodaCrate = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.34, 0.72), new THREE.MeshStandardMaterial({ color: 0x8e2c24, roughness: 0.78 }));
  sodaCrate.position.set(dX + 0.15, dY + 0.17, -13.9); sodaCrate.castShadow = true; scene.add(sodaCrate);
  // Two wooden seating benches along footpath edge
  for (const bz of [-15.0, -9.0]) {
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.07, 1.55), woodAgedMat);
    seat.position.set(dX + 1.25, dY + 0.48, bz); seat.castShadow = true; scene.add(seat);
    for (const lz of [-0.62, 0.62]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.46, 0.07), ironMat);
      leg.position.set(dX + 1.25, dY + 0.23, bz + lz); scene.add(leg);
    }
  }

  // 6. Vintage Black Indian Roadster Bicycle (leaning near Chai Stall / PCO)
  const buildBicycle = (bx, bz, ry) => {
    const by = getTerrainY(bx, bz) + 0.24;
    const g = new THREE.Group();
    g.position.set(bx, by, bz);
    g.rotation.y = ry;
    g.rotation.z = 0.08; // Slight kickstand lean!
    const wheelGeo = new THREE.TorusGeometry(0.34, 0.032, 8, 18);
    for (const wz of [-0.56, 0.56]) {
      const w = new THREE.Mesh(wheelGeo, ironMat);
      w.position.set(0, 0.36, wz); w.rotation.y = Math.PI / 2; w.castShadow = true; g.add(w);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.08, 8), aluMat);
      hub.rotation.z = Math.PI / 2; hub.position.set(0, 0.36, wz); g.add(hub);
    }
    const bar = (a, b, r = 0.022, mat = ironMat) => {
      const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b);
      const len = va.distanceTo(vb);
      const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 6), mat);
      m.position.copy(va).lerp(vb, 0.5);
      m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), vb.clone().sub(va).normalize());
      m.castShadow = true;
      g.add(m);
    };
    bar([0, 0.36, -0.56], [0, 0.80, -0.22]); // rear stay
    bar([0, 0.80, -0.22], [0, 0.82, 0.38]);  // top tube
    bar([0, 0.36, -0.02], [0, 0.82, 0.38]);  // down tube
    bar([0, 0.36, -0.02], [0, 0.84, -0.22]); // seat tube
    bar([0, 0.36, 0.56], [0, 0.98, 0.42]);   // fork
    bar([-0.24, 0.98, 0.40], [0.24, 0.98, 0.40], 0.02, aluMat); // handlebar
    const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.06, 0.24), woodDarkMat);
    saddle.position.set(0, 0.88, -0.22); g.add(saddle);
    const carrier = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.03, 0.44), ironMat);
    carrier.position.set(0, 0.74, -0.54); g.add(carrier);
    scene.add(g);
  };
  buildBicycle(roadCenterX(-10) - 7.1, -9.8, 0.28);
  buildBicycle(roadCenterX(4) - 7.2, 4.2, -0.18);

  // 7. Classic Red Cylindrical Indian Post Box (Dak Dibba) near Police Chowki corner
  const pbZ = -10.5;
  const pbX = roadCenterX(pbZ) + 6.9;
  const pbY = getTerrainY(pbX, pbZ) + 0.24;
  const dakMat = new THREE.MeshStandardMaterial({ color: 0xa6261d, roughness: 0.48, metalness: 0.25 });
  const dakBody = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 1.05, 16), dakMat);
  dakBody.position.set(pbX, pbY + 0.525, pbZ); dakBody.castShadow = true; scene.add(dakBody);
  const dakCap = new THREE.Mesh(new THREE.SphereGeometry(0.26, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), ironMat);
  dakCap.position.set(pbX, pbY + 1.04, pbZ); dakCap.castShadow = true; scene.add(dakCap);
  const dakSlot = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.05, 0.06), ironMat);
  dakSlot.position.set(pbX - 0.22, pbY + 0.86, pbZ); dakSlot.rotation.y = Math.PI / 2; scene.add(dakSlot);

  // 8. Bus Stop Timetable Board + Retro 1990s Wall Handbill Poster Strips
  const bsx = roadCenterX(11) - 7.56, bsz = 11;
  const busBoard = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.9), new THREE.MeshStandardMaterial({ map: tex.busBoardMap, roughness: 0.6 }));
  busBoard.position.set(bsx, 1.88, bsz); busBoard.rotation.y = Math.PI / 2; scene.add(busBoard);

  // Handbills pasted on roadside compound walls
  for (const [px, py, pz, ry] of [
    [roadCenterX(18) + 9.2, 1.15, 17.5, -Math.PI / 2],
    [roadCenterX(-14) + 9.8, 1.15, -18.2, -Math.PI / 2],
    [roadCenterX(6) - 9.4, 1.15, 2.2, Math.PI / 2],
  ]) {
    const bill = new THREE.Mesh(new THREE.PlaneGeometry(1.85, 0.92), posterMat);
    bill.position.set(px, getTerrainY(px, pz) + py, pz);
    bill.rotation.y = ry;
    scene.add(bill);
  }

  // 9. Scattered Damp Fallen Leaves Decals & Mossy Roadside Fern Tufts (Hero Street)
  const leafGeo = new THREE.PlaneGeometry(1.5, 1.5);
  leafGeo.rotateX(-Math.PI / 2);
  for (let i = 0; i < 24; i++) {
    const sd = i % 2 === 0 ? -1 : 1;
    const z = -23 + rng() * 36;
    const x = roadCenterX(z) + sd * (4.1 + rng() * 2.2);
    const decal = new THREE.Mesh(leafGeo, leafDecalMat);
    decal.position.set(x, getTerrainY(x, z) + (Math.abs(x - roadCenterX(z)) > 4.8 ? 0.27 : 0.115), z);
    decal.rotation.y = rng() * Math.PI * 2;
    decal.scale.setScalar(0.75 + rng() * 0.7);
    scene.add(decal);
  }

  const fernMat = new THREE.MeshStandardMaterial({ color: 0x2c4a26, roughness: 0.92, flatShading: true });
  const bougMat = new THREE.MeshStandardMaterial({ color: 0x9c3f58, roughness: 0.85 });
  for (let i = 0; i < 16; i++) {
    const sd = i % 2 === 0 ? -1 : 1;
    const z = -22 + i * 2.2;
    const x = roadCenterX(z) + sd * 7.65;
    const tuft = new THREE.Mesh(new THREE.IcosahedronGeometry(0.24 + rng() * 0.16, 0), fernMat);
    tuft.scale.set(1.2, 0.55, 1.2);
    tuft.position.set(x, getTerrainY(x, z) + 0.30, z);
    scene.add(tuft);
  }
  // Grounded terracotta pots with leafy shrubs & subtle muted bougainvillea accents
  const potMatH = new THREE.MeshStandardMaterial({ color: 0x8a4830, roughness: 0.88 });
  for (const [bx, bz] of [[roadCenterX(-12) - 8.4, -16.8], [roadCenterX(-5.2) - 8.5, -4.6]]) {
    const by = getTerrainY(bx, bz) + 0.24;
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.17, 0.42, 10), potMatH);
    pot.position.set(bx, by + 0.21, bz); pot.castShadow = true; scene.add(pot);
    const bush = new THREE.Mesh(new THREE.IcosahedronGeometry(0.32, 1), fernMat);
    bush.position.set(bx, by + 0.54, bz); bush.scale.set(1.0, 0.82, 1.0); bush.castShadow = true; scene.add(bush);
    for (const [ox, oy, oz] of [[0.18, 0.62, 0.12], [-0.14, 0.68, -0.10], [0.05, 0.76, 0.04]]) {
      const petal = new THREE.Mesh(new THREE.SphereGeometry(0.085, 7, 6), bougMat);
      petal.position.set(bx + ox, by + oy, bz + oz); scene.add(petal);
    }
  }

  // 10. Authentic 1990s Tangled Cable-TV / Telephone Wires along Hero Poles
  const cableMat = new THREE.MeshBasicMaterial({ color: 0x121417 });
  const addSagWire = (a, b, sag) => {
    const mid = a.clone().lerp(b, 0.5); mid.y -= sag;
    const curve = new THREE.CatmullRomCurve3([a, mid, b]);
    scene.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 12, 0.02, 4, false), cableMat));
  };
  const p1 = new THREE.Vector3(roadCenterX(18) - 7.2, 5.2, 18);
  const p2 = new THREE.Vector3(roadCenterX(-6) - 7.2, 5.0, -6);
  const p3 = new THREE.Vector3(roadCenterX(-30) - 7.2, 5.1, -30);
  addSagWire(p1, p2, 0.92);
  addSagWire(p2, p3, 0.88);
  // Drop line into PCO booth & Diner
  addSagWire(p2, new THREE.Vector3(pcoX, pcoY + 2.5, pcoZ), 0.38);
  addSagWire(p2, new THREE.Vector3(roadCenterX(-12) - 10.6, 3.8, -12), 0.45);

  return {
    heroEmissiveMats,
    signMats: [pcoSignMat, kSignMat, medSignMat],
    pcoPos: [pcoX, pcoY, pcoZ],
  };
}
