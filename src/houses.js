import * as THREE from 'three';
import { seeded } from './textures.js';
import { getTerrainY, roadCenterX } from './terrain.js';

export const FARWAY_POS = [
  [-26, 12],
  [50, 14],
  [14, -66],
];

export function buildTownBuildings(scene, tex, haloAnchors) {
  const litWindowMats = [];
  const emissiveMats = [];
  const signMats = [];

  const plinthMat = new THREE.MeshStandardMaterial({ color: 0x67655f, roughness: 0.94 });
  const tileMat = new THREE.MeshStandardMaterial({
    map: tex.tileMap,
    normalMap: tex.tileNormal,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughness: 0.74,
  });
  const solarMat = new THREE.MeshStandardMaterial({
    map: tex.solarMap,
    roughness: 0.14,
    metalness: 0.65,
  });
  const doorMat = new THREE.MeshStandardMaterial({ map: tex.doorMap, roughness: 0.68 });
  const winGrilleMat = new THREE.MeshStandardMaterial({
    map: tex.winFrameMap,
    transparent: true,
    roughness: 0.12,
    metalness: 0.45,
    depthWrite: false,
  });
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x1c1e21, roughness: 0.5, metalness: 0.7 });
  const pipeMat = new THREE.MeshStandardMaterial({ color: 0x3b3d3e, roughness: 0.72, metalness: 0.55 });
  const acMat = new THREE.MeshStandardMaterial({ color: 0x7a807d, roughness: 0.74, metalness: 0.35 });
  const potMat = new THREE.MeshStandardMaterial({ color: 0x8f4930, roughness: 0.85 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x2c4a26, roughness: 0.88 });
  const globeMat = new THREE.MeshStandardMaterial({
    color: 0xffe2a8,
    emissive: 0xffaa44,
    emissiveIntensity: 1.9,
    roughness: 0.15,
  });
  emissiveMats.push(globeMat);

  function addSign(parent, x, y, z, w, h, ry, map) {
    const mat = new THREE.MeshStandardMaterial({
      map,
      emissiveMap: map,
      emissive: 0xffffff,
      emissiveIntensity: 0.08,
      roughness: 0.58,
    });
    signMats.push(mat);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    mesh.position.set(x, y, z);
    mesh.rotation.y = ry;
    parent.add(mesh);
    return mat;
  }

  function addIndianHouse(cfg) {
    const {
      x, z, w, d, h, floors, ry, wallHex, trimHex,
      tankHex = 0x1e2226, signMap = null, colonial = false,
      noWall = false, solar = false, litSeed = 1,
    } = cfg;
    const rng = seeded(litSeed);
    const y0 = getTerrainY(x, z);
    const g = new THREE.Group();
    g.position.set(x, y0, z);
    g.rotation.y = ry;

    const wallMat = new THREE.MeshStandardMaterial({
      color: wallHex,
      map: tex.plasterMap,
      normalMap: tex.plasterNormal,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughness: 0.92,
    });
    const trimMat = new THREE.MeshStandardMaterial({ color: trimHex, roughness: 0.80 });
    const pillarMat = new THREE.MeshStandardMaterial({ color: 0xd9d6ce, roughness: 0.78 });
    const tankMat = new THREE.MeshStandardMaterial({ color: tankHex, roughness: 0.52, metalness: 0.1 });

    // Compound wall + iron gate + brass pillar globe lamps
    if (!colonial && !noWall) {
      const cw = w + 3.2, cd = d + 3.4;
      const wallSeg = (lx, lz, sx, sz) => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(sx, 1.42, sz), wallMat);
        m.position.set(lx, 0.71, lz);
        m.castShadow = true; m.receiveShadow = true;
        g.add(m);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(sx + 0.12, 0.12, sz + 0.12), trimMat);
        cap.position.set(lx, 1.46, lz);
        cap.castShadow = true;
        g.add(cap);
      };
      wallSeg(0, -cd / 2, cw, 0.26);
      wallSeg(-cw / 2, 0, 0.26, cd);
      wallSeg(cw / 2, 0, 0.26, cd);
      const sw = (cw - 3.0) / 2;
      wallSeg(-cw / 2 + sw / 2, cd / 2, sw, 0.26);
      wallSeg(cw / 2 - sw / 2, cd / 2, sw, 0.26);

      for (const gx of [-1.55, 1.55]) {
        const pil = new THREE.Mesh(new THREE.BoxGeometry(0.54, 1.9, 0.54), wallMat);
        pil.position.set(gx, 0.95, cd / 2);
        pil.castShadow = true;
        g.add(pil);
        const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), globeMat);
        lamp.position.set(gx, 2.08, cd / 2);
        g.add(lamp);
        haloAnchors.push({
          x: x + gx * Math.cos(ry) + (cd / 2) * Math.sin(ry),
          y: y0 + 2.08,
          z: z - gx * Math.sin(ry) + (cd / 2) * Math.cos(ry),
          s: 2.2,
          col: 0xffc278,
        });
      }
      for (let ix = -1.1; ix <= 1.1; ix += 0.34) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.38, 0.05), ironMat);
        bar.position.set(ix, 0.72, cd / 2);
        g.add(bar);
      }
    }

    // Deep retaining stone plinth so hillside homes never float
    const th = h * floors;
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 0.8, 7.2, d + 0.8), plinthMat);
    plinth.position.set(0, -3.0, 0);
    plinth.castShadow = true; plinth.receiveShadow = true;
    g.add(plinth);

    // Main weathered plaster house body
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, th, d), wallMat);
    body.position.set(0, 0.6 + th / 2, 0);
    body.castShadow = true; body.receiveShadow = true;
    g.add(body);

    for (let f = 1; f <= floors; f++) {
      const band = new THREE.Mesh(new THREE.BoxGeometry(w + 0.7, 0.28, d + 0.7), trimMat);
      band.position.set(0, 0.6 + f * h, 0);
      band.castShadow = true; band.receiveShadow = true;
      g.add(band);
    }

    // PVC corner rain drain pipes
    for (const sx of [-w / 2 - 0.07, w / 2 + 0.07]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, th + 0.4, 6), pipeMat);
      p.position.set(sx, 0.6 + th / 2, d / 2 - 0.22);
      g.add(p);
    }

    if (colonial) {
      // Grand pitched slate hip roof + double-storey pillared wrap-around veranda
      const roofMat = new THREE.MeshStandardMaterial({ color: 0x383c42, roughness: 0.76, metalness: 0.1 });
      const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w + 2.6, d + 3.0) * 0.56, 4.8, 4), roofMat);
      roof.position.set(0, 0.6 + th + 2.55, 0);
      roof.rotation.y = Math.PI / 4;
      roof.castShadow = true; roof.receiveShadow = true;
      g.add(roof);

      const vf = new THREE.Mesh(new THREE.BoxGeometry(w + 0.5, 0.28, 3.1), pillarMat);
      vf.position.set(0, 0.6 + h, d / 2 + 1.5);
      vf.castShadow = true; vf.receiveShadow = true;
      g.add(vf);

      const vr = new THREE.Mesh(new THREE.BoxGeometry(w + 0.7, 0.30, 3.2), pillarMat);
      vr.position.set(0, 0.6 + th, d / 2 + 1.5);
      vr.castShadow = true;
      g.add(vr);

      for (let i = 0; i < 6; i++) {
        const lx = -w * 0.44 + (i / 5) * w * 0.88;
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.20, th, 10), pillarMat);
        col.position.set(lx, 0.6 + th / 2, d / 2 + 2.75);
        col.castShadow = true;
        g.add(col);
      }
      haloAnchors.push({
        x: x + (d / 2 + 1.6) * Math.sin(ry),
        y: y0 + 3.4,
        z: z + (d / 2 + 1.6) * Math.cos(ry),
        s: 4.5,
        col: 0xffc67d,
      });
    } else {
      // Flat chhat parapet + real 3D balusters
      const py = 0.6 + th + 0.45;
      const par = (lx, lz, sx, sz) => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(sx, 0.84, sz), wallMat);
        m.position.set(lx, py, lz);
        m.castShadow = true; m.receiveShadow = true;
        g.add(m);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(sx + 0.14, 0.12, sz + 0.14), trimMat);
        cap.position.set(lx, py + 0.45, lz);
        g.add(cap);
      };
      par(0, -d / 2, w + 0.3, 0.26);
      par(-w / 2, 0, 0.26, d + 0.3);
      par(w / 2, 0, 0.26, d + 0.3);

      const nb = Math.floor(w / 0.85);
      for (let i = 0; i <= nb; i++) {
        const lx = -w * 0.48 + (i / nb) * w * 0.96;
        const b = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.78, 0.14), pillarMat);
        b.position.set(lx, py - 0.02, d / 2);
        b.castShadow = true;
        g.add(b);
      }
      const fCap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.34, 0.16, 0.34), trimMat);
      fCap.position.set(0, py + 0.44, d / 2);
      g.add(fCap);

      // Mangalore terracotta tiled porch canopy + collared pillars + potted shrubs
      const vp = new THREE.Mesh(new THREE.BoxGeometry(w * 0.94, 0.24, 2.38), tileMat);
      vp.position.set(0, 0.6 + h - 0.14, d / 2 + 1.15);
      vp.rotation.x = 0.08;
      vp.castShadow = true; vp.receiveShadow = true;
      g.add(vp);

      const vf = new THREE.Mesh(new THREE.BoxGeometry(w * 0.94, 0.6, 2.3), plinthMat);
      vf.position.set(0, 0.3, d / 2 + 1.15);
      vf.receiveShadow = true;
      g.add(vf);

      for (let i = 0; i < 3; i++) {
        const lx = -w * 0.4 + i * w * 0.4;
        const p = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.18, h - 0.25, 10), pillarMat);
        p.position.set(lx, 0.6 + (h - 0.25) / 2, d / 2 + 2.05);
        p.castShadow = true;
        g.add(p);
      }
      for (const px of [-w * 0.26, w * 0.26]) {
        const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.18, 0.44, 8), potMat);
        pot.position.set(px, 0.82, d / 2 + 1.88);
        pot.castShadow = true;
        g.add(pot);
        const shrub = new THREE.Mesh(new THREE.IcosahedronGeometry(0.36, 0), leafMat);
        shrub.position.set(px, 1.24, d / 2 + 1.88);
        shrub.castShadow = true;
        g.add(shrub);
      }

      if (floors >= 2) {
        const bf = new THREE.Mesh(new THREE.BoxGeometry(w * 0.62, 0.18, 1.8), pillarMat);
        bf.position.set(0, 0.6 + h + 0.12, d / 2 + 0.95);
        bf.castShadow = true;
        g.add(bf);
        const br = new THREE.Mesh(new THREE.BoxGeometry(w * 0.62, 0.07, 0.08), ironMat);
        br.position.set(0, 0.6 + h + 1.04, d / 2 + 1.78);
        g.add(br);
        for (let rx = -w * 0.28; rx <= w * 0.28; rx += 0.56) {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.9, 0.05), ironMat);
          post.position.set(rx, 0.6 + h + 0.6, d / 2 + 1.78);
          g.add(post);
        }
        // 1990s painted metal window cooler / louver vent hood
        const vent = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.56, 0.42), acMat);
        vent.position.set(w * 0.39, 0.6 + h + 1.32, d / 2 + 0.24);
        vent.castShadow = true;
        g.add(vent);
      }

      // Rooftop mumty + ribbed Sintex water tank + DTH dish + optional solar rack
      const mumty = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.25, 2.4), wallMat);
      mumty.position.set(-w * 0.26, 0.6 + th + 1.18, -d * 0.20);
      mumty.castShadow = true; mumty.receiveShadow = true;
      g.add(mumty);
      const mr = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.16, 2.7), trimMat);
      mr.position.set(-w * 0.26, 0.6 + th + 2.38, -d * 0.20);
      mr.castShadow = true;
      g.add(mr);

      const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.72, 1.48, 14), tankMat);
      tank.position.set(w * 0.28, 0.6 + th + 0.86, -d * 0.22);
      tank.castShadow = true;
      g.add(tank);

      // 1990s Doordarshan aluminum Yagi TV antenna (replaces anachronistic DTH dish!)
      const antGroup = new THREE.Group();
      antGroup.position.set(w * 0.18, 0.6 + th + 0.65, d * 0.12);
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.032, 2.35, 6), acMat);
      mast.position.y = 1.18; antGroup.add(mast);
      const boom = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 1.15), acMat);
      boom.position.set(0, 2.15, 0); antGroup.add(boom);
      for (const ez of [-0.45, -0.15, 0.15, 0.45]) {
        const el = new THREE.Mesh(new THREE.BoxGeometry(0.82 - Math.abs(ez) * 0.4, 0.025, 0.025), acMat);
        el.position.set(0, 2.15, ez); antGroup.add(el);
      }
      g.add(antGroup);

      // Authentic 1990s terrace clothesline with hanging muted cotton garments (replaces solar panel!)
      if (solar) {
        const poleMatW = new THREE.MeshStandardMaterial({ color: 0x5c422c, roughness: 0.9 });
        for (const cx of [-1.2, 1.2]) {
          const cp = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 1.45, 6), poleMatW);
          cp.position.set(cx, 0.6 + th + 0.72, d * 0.22); cp.castShadow = true; g.add(cp);
        }
        const rope = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.02, 0.02), ironMat);
        rope.position.set(0, 0.6 + th + 1.38, d * 0.22); g.add(rope);
        [[ -0.68, 0xc7c2b6 ], [ -0.05, 0x455a70 ], [ 0.56, 0x9c5a44 ]].forEach(([cx, col]) => {
          const cloth = new THREE.Mesh(
            new THREE.BoxGeometry(0.46, 0.56, 0.03),
            new THREE.MeshStandardMaterial({ color: col, roughness: 0.92 })
          );
          cloth.position.set(cx, 0.6 + th + 1.09, d * 0.22); cloth.castShadow = true; g.add(cloth);
        });
      }
    }

    // Carved teak door
    const door = new THREE.Mesh(new THREE.PlaneGeometry(1.38, 2.3), doorMat);
    door.position.set(0, 1.74, d / 2 + 0.04);
    g.add(door);

    // Recessed grilled windows with lived-in warm tungsten glow
    const xs = colonial ? [-w * 0.36, -w * 0.14, w * 0.14, w * 0.36] : [-w * 0.30, w * 0.30];
    for (let f = 0; f < floors; f++) {
      const wy = 0.6 + f * h + h * 0.52;
      for (const wx of xs) {
        const isLit = rng() > 0.18;
        const winMat = new THREE.MeshStandardMaterial({
          color: isLit ? 0x3b3022 : 0x1c2228,
          emissive: isLit ? 0xffae4a : 0x000000,
          emissiveIntensity: 0.2,
          roughness: 0.25,
        });
        if (isLit) litWindowMats.push(winMat);
        for (const [zSide, rot] of [[d / 2, 0], [-d / 2, Math.PI]]) {
          const pane = new THREE.Mesh(new THREE.PlaneGeometry(1.56, 1.36), winMat);
          pane.position.set(wx, wy, zSide + (rot === 0 ? 0.025 : -0.025));
          pane.rotation.y = rot;
          g.add(pane);
          const grille = new THREE.Mesh(new THREE.PlaneGeometry(1.62, 1.42), winGrilleMat);
          grille.position.set(wx, wy, zSide + (rot === 0 ? 0.06 : -0.06));
          grille.rotation.y = rot;
          g.add(grille);
          if (!colonial) {
            const ch = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.10, 0.66), trimMat);
            ch.position.set(wx, wy + 0.8, zSide + (rot === 0 ? 0.34 : -0.34));
            ch.castShadow = true;
            g.add(ch);
          }
        }
      }
    }

    if (signMap) {
      if (colonial) addSign(g, 0, 0.6 + th + 0.95, d / 2 + 3.25, 6.8, 1.6, 0, signMap);
      else addSign(g, 0, 0.6 + th + 1.65, d / 2 + 0.45, 6.8, 1.55, 0, signMap);
    }

    scene.add(g);
    return g;
  }

  // ---- COMPLETE FROM TOWN NEIGHBORHOOD ----
  const specs = [
    { x: roadCenterX(24) - 15,   z: 24,  w: 10.4, d: 8.6, h: 3.3, floors: 2, ry: Math.PI / 2,  wallHex: 0xd1c4ad, trimHex: 0x705647, tankHex: 0xd0d3d5, solar: true, litSeed: 11 },
    { x: roadCenterX(6) - 15.5,  z: 6,   w: 10.8, d: 8.6, h: 3.4, floors: 2, ry: Math.PI / 2,  wallHex: 0xbd7a61, trimHex: 0x754233, litSeed: 22 },
    { x: roadCenterX(-12) - 16,  z: -12, w: 12.4, d: 8.8, h: 3.5, floors: 1, ry: Math.PI / 2,  wallHex: 0xdbd1bd, trimHex: 0xa84d38, signMap: tex.signs.diner, noWall: true, litSeed: 33 },
    { x: roadCenterX(-30) - 16,  z: -30, w: 10.0, d: 8.2, h: 3.3, floors: 2, ry: Math.PI / 2,  wallHex: 0xd6d9d4, trimHex: 0x61666b, solar: true, litSeed: 44 },
    { x: roadCenterX(18) + 15.5, z: 18,  w: 10.6, d: 8.4, h: 3.3, floors: 2, ry: -Math.PI / 2, wallHex: 0xd1c2a3, trimHex: 0x755742, litSeed: 55 },
    { x: roadCenterX(4) + 15.5,  z: 4,   w: 10.4, d: 8.4, h: 3.3, floors: 2, ry: -Math.PI / 2, wallHex: 0x94a88f, trimHex: 0x52634d, solar: true, litSeed: 66 },
    { x: roadCenterX(-14) + 16,  z: -14, w: 11.6, d: 8.6, h: 3.4, floors: 1, ry: -Math.PI / 2, wallHex: 0xd9d4c7, trimHex: 0x3d5775, signMap: tex.signs.police, litSeed: 77 },
    { x: roadCenterX(-32) + 16,  z: -32, w: 10.2, d: 8.2, h: 3.2, floors: 2, ry: -Math.PI / 2, wallHex: 0xc9b89e, trimHex: 0x7a5947, litSeed: 88 },
    { x: 36, z: -16, w: 11.8, d: 8.6, h: 3.5, floors: 2, ry: 0,            wallHex: 0xdce3d9, trimHex: 0x387a5c, signMap: tex.signs.clinic, litSeed: 101 },
    { x: 49, z: 6,   w: 13.2, d: 8.2, h: 3.6, floors: 1, ry: -Math.PI / 2, wallHex: 0xdbD4C2, trimHex: 0x475c7a, signMap: tex.signs.school, litSeed: 102 },
    { x: 49, z: 22,  w: 9.6,  d: 7.8, h: 3.2, floors: 1, ry: -Math.PI / 2, wallHex: 0xc29475, trimHex: 0x704738, litSeed: 103 },
    { x: 49, z: -28, w: 9.8,  d: 8.0, h: 3.2, floors: 2, ry: -Math.PI / 2, wallHex: 0xc2ccbd, trimHex: 0x576b57, litSeed: 104 },
    { x: -34, z: -66, w: 19.0, d: 11.5, h: 4.0, floors: 2, ry: 0.35, wallHex: 0xe0ded6, trimHex: 0x7a756e, colonial: true, signMap: tex.signs.kothi, litSeed: 99 },
  ];
  specs.forEach(addIndianHouse);

  // Chai & Diner Authentic 1990s Timber Fascia + 7 Enamel-Shaded Bare Tungsten Bulbs (replaces LED strip!)
  const dinerX = roadCenterX(-12) - 11.0;
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x5e3e28, roughness: 0.8 });
  const fascia = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.28, 10.8), woodMat);
  fascia.position.set(dinerX, 4.18, -12);
  fascia.castShadow = true;
  scene.add(fascia);
  const dinerBulbMat = new THREE.MeshStandardMaterial({
    color: 0xffe4ad,
    emissive: 0xffa438,
    emissiveIntensity: 2.5,
  });
  emissiveMats.push(dinerBulbMat);
  for (let i = 0; i < 7; i++) {
    const bz = -16.5 + i * 1.5;
    const shade = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.14, 10), ironMat);
    shade.position.set(dinerX + 0.16, 4.02, bz);
    scene.add(shade);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 6), dinerBulbMat);
    bulb.position.set(dinerX + 0.16, 3.92, bz);
    scene.add(bulb);
  }
  haloAnchors.push({ x: dinerX + 0.2, y: 3.92, z: -12, s: 6.2, col: 0xffad52 });
  haloAnchors.push({ x: dinerX + 0.2, y: 3.92, z: -15.5, s: 3.6, col: 0xffb866 });
  haloAnchors.push({ x: dinerX + 0.2, y: 3.92, z: -8.5, s: 3.6, col: 0xffb866 });

  for (const dz of [-15, -9]) {
    const tbl = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.08, 1.5), woodMat);
    tbl.position.set(dinerX + 2.1, 0.76, dz); tbl.castShadow = true;
    scene.add(tbl);
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.74, 0.18), ironMat);
    leg.position.set(dinerX + 2.1, 0.37, dz);
    scene.add(leg);
  }

  // Police Chowki waving tricolor flag
  const fpX = roadCenterX(-14) + 10.5, fpZ = -9.5;
  const fp = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 6.6, 8), acMat);
  fp.position.set(fpX, 3.3, fpZ); fp.castShadow = true;
  scene.add(fp);
  const flagGroup = new THREE.Group();
  flagGroup.position.set(fpX, 6.2, fpZ);
  [[0xea8029, 0], [0xf2f2ed, -0.28], [0x298542, -0.56]].forEach(([col, dy]) => {
    const band = new THREE.Mesh(
      new THREE.BoxGeometry(1.3, 0.28, 0.04),
      new THREE.MeshStandardMaterial({ color: col, roughness: 0.85 })
    );
    band.position.set(0.65, dy, 0);
    flagGroup.add(band);
  });
  scene.add(flagGroup);

  // Colony Kothi Grounded Glass Greenhouse
  const gx = -18, gz = -63, gy = getTerrainY(gx, gz);
  const ghBase = new THREE.Mesh(new THREE.BoxGeometry(6.8, 5.0, 4.4), plinthMat);
  ghBase.position.set(gx, gy - 1.6, gz); ghBase.receiveShadow = true; ghBase.castShadow = true;
  scene.add(ghBase);
  const ghGlass = new THREE.Mesh(
    new THREE.BoxGeometry(6.4, 2.2, 4.0),
    new THREE.MeshPhysicalMaterial({ color: 0xbdd6d2, roughness: 0.08, metalness: 0.14, clearcoat: 1.0, transparent: true, opacity: 0.44 })
  );
  ghGlass.position.set(gx, gy + 2.0, gz);
  scene.add(ghGlass);
  const growLamp = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.25, 1.1), globeMat);
  growLamp.position.set(gx, gy + 2.1, gz);
  scene.add(growLamp);
  haloAnchors.push({ x: gx, y: gy + 2.1, z: gz, s: 4.0, col: 0xffd175 });

  // Kali Petrol Pump
  const px = roadCenterX(32) + 10.5, pz = 32, py = getTerrainY(px, pz);
  const pad = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.3, 8.6), plinthMat);
  pad.position.set(px, py + 0.15, pz); pad.receiveShadow = true;
  scene.add(pad);
  for (const ox of [-4.2, 4.2]) {
    for (const oz of [-3.0, 3.0]) {
      const c = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 4.2, 8), acMat);
      c.position.set(px + ox, py + 2.4, pz + oz); c.castShadow = true;
      scene.add(c);
    }
  }
  const can = new THREE.Mesh(new THREE.BoxGeometry(11.8, 0.68, 8.4), new THREE.MeshStandardMaterial({ color: 0xb33829, roughness: 0.55 }));
  can.position.set(px, py + 4.75, pz); can.castShadow = true;
  scene.add(can);
  const canLight = new THREE.Mesh(new THREE.BoxGeometry(9.4, 0.08, 5.6), globeMat);
  canLight.position.set(px, py + 4.38, pz);
  scene.add(canLight);
  haloAnchors.push({ x: px, y: py + 4.1, z: pz, s: 7.5, col: 0xffd896 });
  for (const ox of [-1.8, 1.8]) {
    const pump = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.5, 0.55), new THREE.MeshStandardMaterial({ color: 0xb83829, roughness: 0.45 }));
    pump.position.set(px + ox, py + 1.05, pz); pump.castShadow = true;
    scene.add(pump);
  }
  addSign(scene, px - 5.95, py + 4.85, pz, 5.8, 1.3, -Math.PI / 2, tex.signs.fuel);

  // Chhota Mandir (with solid roof slab connecting 4 pillars to spire!)
  const mx = 30, mz = 20, my = getTerrainY(mx, mz);
  const mBase = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.6, 7.2), new THREE.MeshStandardMaterial({ color: 0xc8c0ae, roughness: 0.88 }));
  mBase.position.set(mx, my + 0.3, mz); mBase.receiveShadow = true; mBase.castShadow = true;
  scene.add(mBase);
  for (const ox of [-2.2, 2.2]) {
    for (const oz of [-2.2, 2.2]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 3.2, 8), new THREE.MeshStandardMaterial({ color: 0xdcd5c5, roughness: 0.8 }));
      p.position.set(mx + ox, my + 2.2, mz + oz); p.castShadow = true;
      scene.add(p);
    }
  }
  const mRoof = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.34, 5.6), new THREE.MeshStandardMaterial({ color: 0xc66138, roughness: 0.72 }));
  mRoof.position.set(mx, my + 3.85, mz); mRoof.castShadow = true; mRoof.receiveShadow = true;
  scene.add(mRoof);
  const mDome = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 2.4, 1.8, 4), new THREE.MeshStandardMaterial({ color: 0xd9cfc0, roughness: 0.78 }));
  mDome.position.set(mx, my + 4.92, mz); mDome.rotation.y = Math.PI / 4; mDome.castShadow = true;
  scene.add(mDome);
  const mSpire = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 1.25, 1.9, 4), new THREE.MeshStandardMaterial({ color: 0xcc7038, roughness: 0.6 }));
  mSpire.position.set(mx, my + 6.72, mz); mSpire.rotation.y = Math.PI / 4; mSpire.castShadow = true;
  scene.add(mSpire);
  const diya = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), globeMat);
  diya.position.set(mx, my + 1.5, mz);
  scene.add(diya);
  haloAnchors.push({ x: mx, y: my + 1.5, z: mz, s: 3.4, col: 0xffaa42 });

  // Stone Talisman Hut (-18, +48)
  const hx = -18, hz = 48, hy = getTerrainY(hx, hz);
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x55534c, roughness: 0.96 });
  const hL = new THREE.Mesh(new THREE.BoxGeometry(0.7, 2.2, 3.4), stoneMat); hL.position.set(hx - 1.8, hy + 1.1, hz); hL.castShadow = true; scene.add(hL);
  const hR = new THREE.Mesh(new THREE.BoxGeometry(0.7, 2.2, 3.4), stoneMat); hR.position.set(hx + 1.8, hy + 1.1, hz); hR.castShadow = true; scene.add(hR);
  const hB = new THREE.Mesh(new THREE.BoxGeometry(4.2, 2.2, 0.7), stoneMat); hB.position.set(hx, hy + 1.1, hz - 1.5); hB.castShadow = true; scene.add(hB);
  const hTop = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.6, 3.9), stoneMat); hTop.position.set(hx, hy + 2.4, hz); hTop.castShadow = true; scene.add(hTop);

  // Bus Stop Shelter + Highway Milestone (KALI MARG 0 KM) + Twin-Pole Transformer
  const bsx = roadCenterX(11) - 6.8, bsz = 11;
  const bsPad = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.32, 4.4), plinthMat); bsPad.position.set(bsx, 0.16, bsz); bsPad.receiveShadow = true; scene.add(bsPad);
  const bsBack = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.4, 4.2), acMat); bsBack.position.set(bsx - 0.9, 1.5, bsz); bsBack.castShadow = true; scene.add(bsBack);
  const bsRoof = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.16, 4.6), tileMat); bsRoof.position.set(bsx, 2.78, bsz); bsRoof.castShadow = true; scene.add(bsRoof);
  const bsBench = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.12, 3.4), woodMat); bsBench.position.set(bsx - 0.45, 0.72, bsz); scene.add(bsBench);

  const msx = roadCenterX(10) + 5.9, msz = 10;
  const msStone = new THREE.Mesh(new THREE.BoxGeometry(0.76, 1.0, 0.36), new THREE.MeshStandardMaterial({ color: 0xdddad0, roughness: 0.85 }));
  msStone.position.set(msx, 0.55, msz); msStone.castShadow = true; scene.add(msStone);
  const msFace = new THREE.Mesh(new THREE.PlaneGeometry(0.74, 0.96), new THREE.MeshStandardMaterial({ map: tex.milestoneMap, roughness: 0.65 }));
  msFace.position.set(msx, 0.56, msz + 0.19); scene.add(msFace);

  const trX = roadCenterX(-6) + 8.6, trZ = -8.4;
  for (const dx of [-0.9, 0.9]) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 6.2, 6), plinthMat);
    p.position.set(trX + dx, 3.1, trZ); p.castShadow = true; scene.add(p);
  }
  const trBox = new THREE.Mesh(new THREE.BoxGeometry(1.35, 1.55, 0.95), new THREE.MeshStandardMaterial({ color: 0x4b5659, roughness: 0.62, metalness: 0.35 }));
  trBox.position.set(trX, 3.25, trZ); trBox.castShadow = true; scene.add(trBox);

  // Fallen Tree Checkpoint (-56)
  const fz = -56, fx = roadCenterX(fz);
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.68, 9.2, 10), new THREE.MeshStandardMaterial({ color: 0x3b2c20, roughness: 0.95 }));
  trunk.position.set(fx + 2.6, getTerrainY(fx + 2.6, fz) + 0.52, fz);
  trunk.rotation.z = Math.PI / 2 - 0.05;
  trunk.rotation.y = 0.22;
  trunk.castShadow = true;
  scene.add(trunk);
  const warnPole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.5, 6), ironMat);
  warnPole.position.set(fx - 5.9, getTerrainY(fx - 5.9, fz) + 1.25, fz + 2);
  scene.add(warnPole);
  const warnSign = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.4), new THREE.MeshStandardMaterial({ map: tex.warnMap, transparent: true, roughness: 0.5 }));
  warnSign.position.set(fx - 5.9, getTerrainY(fx - 5.9, fz) + 2.6, fz + 2.04);
  scene.add(warnSign);

  // Radio Tower (East Ridge +56, -74) with pulsing HDR red beacon
  const rx = 56, rz = -74, ry = getTerrainY(rx, rz);
  for (let i = 0; i < 7; i++) {
    const seg = new THREE.Mesh(
      new THREE.CylinderGeometry(2.0 - (i + 1) * 0.24, 2.0 - i * 0.24, 4.2, 4, 1, true),
      new THREE.MeshStandardMaterial({ color: i % 2 ? 0xe0e0dc : 0xc8372d, wireframe: true, roughness: 0.6 })
    );
    seg.position.set(rx, ry + i * 4.2 + 2.1, rz);
    scene.add(seg);
  }
  const radioBeaconMat = new THREE.MeshStandardMaterial({ color: 0xff3b30, emissive: 0xff2218, emissiveIntensity: 3.5 });
  const radioBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.55, 10, 8), radioBeaconMat);
  radioBeacon.position.set(rx, ry + 29.8, rz);
  scene.add(radioBeacon);

  // Hidden Lighthouse (NW Bluff -58, -98) with rotating golden beam
  const lhx = -58, lhz = -98, lhy = getTerrainY(lhx, lhz);
  [[3.2, 2.3, 6, 0xe0dcd4], [2.3, 1.9, 6, 0xbd3329], [1.9, 1.6, 5, 0xe0dcd4]].forEach(([rb, rt, hh, col], idx) => {
    const yOff = idx === 0 ? 3 : idx === 1 ? 9 : 14.5;
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, hh, 12), new THREE.MeshStandardMaterial({ color: col, roughness: 0.72 }));
    m.position.set(lhx, lhy + yOff, lhz); m.castShadow = true;
    scene.add(m);
  });
  const lhLens = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 2.0, 12), globeMat);
  lhLens.position.set(lhx, lhy + 18.0, lhz);
  scene.add(lhLens);
  const lhCap = new THREE.Mesh(new THREE.ConeGeometry(1.6, 1.9, 12), ironMat);
  lhCap.position.set(lhx, lhy + 19.9, lhz);
  scene.add(lhCap);
  haloAnchors.push({ x: lhx, y: lhy + 18.0, z: lhz, s: 11.0, col: 0xffe296 });

  const lhPivot = new THREE.Group();
  lhPivot.position.set(lhx, lhy + 18.0, lhz);
  const beamGeo = new THREE.ConeGeometry(11, 68, 20, 1, true);
  beamGeo.rotateX(-Math.PI / 2);
  beamGeo.translate(0, 0, 34);
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xffe8a6,
    transparent: true,
    opacity: 0.18,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  lhPivot.add(new THREE.Mesh(beamGeo, beamMat));
  scene.add(lhPivot);

  // Farway Trees
  const fwMat = new THREE.MeshStandardMaterial({ color: 0x4ad9e6, emissive: 0x20c4d4, emissiveIntensity: 2.2 });
  emissiveMats.push(fwMat);
  FARWAY_POS.forEach(([fx0, fz0]) => {
    const fy0 = getTerrainY(fx0, fz0);
    const t = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.96, 5.2, 8), new THREE.MeshStandardMaterial({ color: 0x3b2e22, roughness: 0.95 }));
    t.position.set(fx0, fy0 + 2.6, fz0); t.castShadow = true;
    scene.add(t);
    const portal = new THREE.Mesh(new THREE.BoxGeometry(0.62, 1.45, 0.2), fwMat);
    portal.position.set(fx0, fy0 + 1.5, fz0 + 0.72);
    scene.add(portal);
    haloAnchors.push({ x: fx0, y: fy0 + 1.5, z: fz0 + 0.72, s: 3.6, col: 0x4cd9e8 });
  });

  // Car Graveyard + Parked Chowki Jeep & Diner Sedan
  const addCarShell = (cx, cz, ry, col) => {
    const cy = getTerrainY(cx, cz);
    const g = new THREE.Group();
    g.position.set(cx, cy, cz);
    g.rotation.y = ry;
    const bm = new THREE.MeshStandardMaterial({ color: col, roughness: 0.58, metalness: 0.25 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.64, 4.1), bm); body.position.y = 0.62; body.castShadow = true; g.add(body);
    const cab = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.52, 2.1), bm); cab.position.y = 1.18; cab.castShadow = true; g.add(cab);
    scene.add(g);
  };
  addCarShell(-30, 26, 0.4, 0x6b3d2e);
  addCarShell(-35, 28, -0.6, 0x4c5c52);
  addCarShell(-28, 33, 1.2, 0x5c5752);
  addCarShell(-37, 35, 0.85, 0x705c3d);
  addCarShell(roadCenterX(-14) + 9.2, -14, 0.0, 0x42573d);
  addCarShell(roadCenterX(-20.5) - 9.4, -20.5, 0.0, 0xc2beb0);

  return {
    litWindowMats, emissiveMats, signMats, flagGroup, lhPivot, beamMat,
    radioBeacon, radioBeaconMat, dinerX, fallenCenter: [fx, fz],
    radioPos: [rx, ry + 29.8, rz],
    chowkiBeaconPos: [fpX - 1.2, 4.4, fpZ - 4.5],
  };
}
