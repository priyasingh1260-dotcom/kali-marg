import * as THREE from 'three';
import { seeded } from './textures.js';
import { getTerrainY, roadCenterX, lerp } from './terrain.js';

export function buildNatureAndAtmosphere(scene, tex, { dinerX, fallenCenter }) {
  const rng = seeded(777);

  // 1. Organic Multi-Tier Himalayan Deodar / Pine Forest (InstancedMesh — 420 rich 3D trees in minimal draw calls!)
  const treeCoords = [];
  for (let i = 0; i < 420; i++) {
    const z = lerp(-136, 64, rng());
    const x = (rng() * 2 - 1) * 108;
    const dRoad = Math.abs(x - roadCenterX(z));
    if (dRoad < 9.8) continue;
    if (dRoad < 24 && z > -42 && z < 34) continue;
    if (x > 8 && x < 56 && z > -36 && z < 44) continue;
    if (Math.hypot(x + 34, z + 66) < 16) continue;
    if (x > -36 && x < -12 && z > -58 && z < -36) continue; // Keep Colony Kothi sightline open!
    if (x > -4 && x < 34 && z > 18 && z < 60) continue; // Keep Overview drone foreground completely clear!
    if (Math.hypot(x + 32, z - 28) < 9) continue;
    if (Math.hypot(x + 58, z + 98) < 9 || Math.hypot(x - 56, z + 74) < 8) continue;
    treeCoords.push({ x, y: getTerrainY(x, z), z, sc: 0.78 + rng() * 0.85, ry: rng() * Math.PI * 2, shade: 0.72 + rng() * 0.42 });
  }

  const count = treeCoords.length;
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x3b2a1e, roughness: 0.95 });
  const trunkInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.18, 0.36, 5.2, 6), trunkMat, count);
  trunkInst.castShadow = true; trunkInst.receiveShadow = true;

  // 4 layered organic drooping pine tiers per tree!
  const tierDefs = [
    { r: 3.15, h: 3.9, y: 4.7, col: 0x1e3322 },
    { r: 2.65, h: 3.7, y: 7.0, col: 0x243c27 },
    { r: 2.05, h: 3.4, y: 9.1, col: 0x29442c },
    { r: 1.32, h: 3.0, y: 11.0, col: 0x304e33 },
  ];
  const tierInsts = tierDefs.map((td, ti) => {
    const geo = new THREE.ConeGeometry(td.r, td.h, 9);
    const mat = new THREE.MeshStandardMaterial({ color: td.col, roughness: 0.93 });
    const inst = new THREE.InstancedMesh(geo, mat, count);
    inst.castShadow = ti < 2;
    inst.receiveShadow = true;
    return inst;
  });

  const dummy = new THREE.Object3D();
  const cTmp = new THREE.Color();
  treeCoords.forEach((t, i) => {
    dummy.position.set(t.x, t.y + 2.6 * t.sc, t.z);
    dummy.rotation.set(0, t.ry, 0);
    dummy.scale.setScalar(t.sc);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(i, dummy.matrix);

    tierDefs.forEach((td, ti) => {
      dummy.position.set(t.x + Math.sin(ti * 1.7 + t.ry) * 0.14, t.y + td.y * t.sc, t.z + Math.cos(ti * 1.9 + t.ry) * 0.14);
      dummy.rotation.set(0, t.ry + ti * 0.55, 0);
      dummy.scale.setScalar(t.sc * (0.94 + ti * 0.02));
      dummy.updateMatrix();
      tierInsts[ti].setMatrixAt(i, dummy.matrix);
      cTmp.setHex(td.col).multiplyScalar(t.shade);
      tierInsts[ti].setColorAt(i, cTmp);
    });
  });
  scene.add(trunkInst);
  tierInsts.forEach((inst) => scene.add(inst));

  // 2. Ground Clutter: 120 Scattered Shrubs & Mossy Boulders
  const bushGeo = new THREE.IcosahedronGeometry(0.68, 0);
  const bushInst = new THREE.InstancedMesh(bushGeo, new THREE.MeshStandardMaterial({ color: 0x2b4524, roughness: 0.94, flatShading: true }), 68);
  const rockGeo = new THREE.DodecahedronGeometry(0.58, 0);
  const rockInst = new THREE.InstancedMesh(rockGeo, new THREE.MeshStandardMaterial({ color: 0x5c5e58, roughness: 0.92, flatShading: true }), 52);
  let bi = 0, ri = 0;
  for (let i = 0; i < 160 && (bi < 68 || ri < 52); i++) {
    const z = lerp(-72, 50, rng()), x = (rng() * 2 - 1) * 58;
    if (Math.abs(x - roadCenterX(z)) < 8.0) continue;
    const y = getTerrainY(x, z);
    dummy.position.set(x, y + 0.25, z);
    dummy.rotation.set(rng(), rng() * 3, rng());
    if (rng() > 0.44 && bi < 68) {
      dummy.scale.set(0.9 + rng() * 0.9, 0.55 + rng() * 0.45, 0.9 + rng() * 0.8);
      dummy.updateMatrix();
      bushInst.setMatrixAt(bi++, dummy.matrix);
    } else if (ri < 52) {
      dummy.scale.set(0.8 + rng() * 1.1, 0.5 + rng() * 0.6, 0.8 + rng() * 1.0);
      dummy.updateMatrix();
      rockInst.setMatrixAt(ri++, dummy.matrix);
    }
  }
  bushInst.count = bi; bushInst.receiveShadow = true; scene.add(bushInst);
  rockInst.count = ri; rockInst.receiveShadow = true; scene.add(rockInst);

  // 3. Animated Brundles Lake Water Shader (ripples + Fresnel sky reflection + rain splash rings)
  const waterUniforms = {
    uTime: { value: 0 },
    uSunDir: { value: new THREE.Vector3(0.4, 0.7, 0.4) },
    uSunCol: { value: new THREE.Color(0xffeacc) },
    uSkyTop: { value: new THREE.Color(0x647882) },
    uFogCol: { value: new THREE.Color(0x9fb0b5) },
    uFogDensity: { value: 0.0075 },
    uRain: { value: 0.0 },
  };
  const waterMat = new THREE.ShaderMaterial({
    uniforms: waterUniforms,
    transparent: true,
    vertexShader: `
      varying vec3 vW;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vW = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: `
      uniform float uTime, uFogDensity, uRain;
      uniform vec3 uSunDir, uSunCol, uSkyTop, uFogCol;
      varying vec3 vW;
      void main() {
        vec2 p = vW.xz;
        float w1 = sin(p.x * 1.1 + uTime * 1.4) * 0.04;
        float w2 = cos(p.y * 1.4 - uTime * 1.1 + p.x * 0.5) * 0.032;
        float w3 = sin((p.x - p.y) * 2.2 + uTime * 2.1) * 0.02;
        if (uRain > 0.2) w3 += sin(length(fract(p * 0.72) - 0.5) * 28.0 - uTime * 12.0) * 0.065 * uRain;
        vec3 n = normalize(vec3(w1 + w3, 1.0, w2 - w3));
        vec3 V = normalize(cameraPosition - vW);
        float fres = pow(1.0 - max(dot(n, V), 0.0), 3.4);
        vec3 deep = vec3(0.035, 0.085, 0.105);
        vec3 refl = mix(uFogCol, uSkyTop * 1.1, 0.55 + n.x * 0.4);
        vec3 col = mix(deep, refl, clamp(fres * 0.94 + 0.16, 0.0, 1.0));
        col += uSunCol * pow(max(dot(n, normalize(uSunDir + V)), 0.0), 96.0) * 0.9;
        float d = length(cameraPosition - vW);
        float fa = clamp(1.0 - exp(-uFogDensity * uFogDensity * d * d), 0.0, 1.0);
        gl_FragColor = vec4(mix(col, uFogCol, fa), 0.92);
      }`,
  });
  const lake = new THREE.Mesh(new THREE.PlaneGeometry(28, 22), waterMat);
  lake.rotation.x = -Math.PI / 2;
  lake.position.set(34, -0.22, 36);
  scene.add(lake);

  // Wooden jetty, bench & boulders
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x523c2c, roughness: 0.88 });
  const jetty = new THREE.Mesh(new THREE.BoxGeometry(7.5, 0.2, 2.2), woodMat);
  jetty.position.set(24, 0.18, 36); jetty.castShadow = true; jetty.receiveShadow = true;
  scene.add(jetty);
  const bench = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.14, 0.52), woodMat);
  bench.position.set(21, 0.55, 33.4); scene.add(bench);

  // 4. Circling Black Crows above Fallen Tree
  const crows = [];
  const crowMat = new THREE.MeshBasicMaterial({ color: 0x0e1012, side: THREE.DoubleSide });
  const wingGeo = new THREE.BufferGeometry();
  wingGeo.setAttribute('position', new THREE.Float32BufferAttribute([0,0,0.28, -0.72,0.08,-0.12, 0,0,-0.22, 0,0,0.28, 0,0,-0.22, 0.72,0.08,-0.12], 3));
  for (let i = 0; i < 8; i++) {
    const m = new THREE.Mesh(wingGeo, crowMat);
    scene.add(m);
    crows.push({ mesh: m, idx: i, r: 9 + i * 2.0, h: 12 + i * 1.25 });
  }

  // 5. Drifting Valley Mist Wisps & Chai & Diner Rising Steam
  const mists = [];
  for (let i = 0; i < 22; i++) {
    const z = lerp(-124, 34, rng()), x = (rng() * 2 - 1) * 76;
    const mat = new THREE.SpriteMaterial({ map: tex.mistMap, transparent: true, opacity: 0.24, depthWrite: false });
    const sp = new THREE.Sprite(mat);
    const s = 26 + rng() * 28;
    sp.scale.set(s, s * 0.52, 1);
    sp.position.set(x, getTerrainY(x, z) + 4.5 + rng() * 10, z);
    scene.add(sp);
    mists.push({ sp, mat, speed: 0.8 + rng() * 1.4 });
  }

  const steam = [];
  for (let i = 0; i < 6; i++) {
    const mat = new THREE.SpriteMaterial({ map: tex.mistMap, transparent: true, opacity: 0.25, depthWrite: false });
    const sp = new THREE.Sprite(mat);
    scene.add(sp);
    steam.push({ sp, mat, phase: i / 6 });
  }

  // 6. Twinkling Fireflies around Brundles Lake at dusk/night
  const fireflyCount = 32;
  const ffPos = new Float32Array(fireflyCount * 3);
  const ffBase = [];
  for (let i = 0; i < fireflyCount; i++) {
    const x = 22 + rng() * 26, y = 0.8 + rng() * 2.6, z = 25 + rng() * 24;
    ffPos[i * 3] = x; ffPos[i * 3 + 1] = y; ffPos[i * 3 + 2] = z;
    ffBase.push({ x, y, z, ph: rng() * Math.PI * 2 });
  }
  const ffGeo = new THREE.BufferGeometry();
  ffGeo.setAttribute('position', new THREE.BufferAttribute(ffPos, 3));
  const ffMat = new THREE.PointsMaterial({ color: 0xe6ff7a, map: tex.haloMap, size: 1.0, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  scene.add(new THREE.Points(ffGeo, ffMat));

  // 7. 3D Slanted Rain Streaks (LineSegments)
  const rainCount = 700;
  const rainArr = new Float32Array(rainCount * 6);
  for (let i = 0; i < rainCount; i++) {
    const rx = (rng() - 0.5) * 90, ry = rng() * 34, rz = (rng() - 0.5) * 90 - 15;
    rainArr[i * 6] = rx; rainArr[i * 6 + 1] = ry; rainArr[i * 6 + 2] = rz;
    rainArr[i * 6 + 3] = rx + 0.14; rainArr[i * 6 + 4] = ry + 1.45; rainArr[i * 6 + 5] = rz;
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainArr, 3));
  const rainMat = new THREE.LineBasicMaterial({ color: 0xc8d9e4, transparent: true, opacity: 0, depthWrite: false });
  const rainLines = new THREE.LineSegments(rainGeo, rainMat);
  scene.add(rainLines);

  return {
    update(t, dt, atm, weather) {
      // Lake shader
      waterUniforms.uTime.value = t;
      waterUniforms.uSunDir.value.copy(atm.sunVec);
      waterUniforms.uSunCol.value.copy(atm.sunColor);
      waterUniforms.uSkyTop.value.copy(atm.skyTop);
      waterUniforms.uFogCol.value.copy(atm.fogColor);
      waterUniforms.uFogDensity.value = atm.fogDensity;
      waterUniforms.uRain.value = atm.rainAmt;

      // Crows circling Fallen Tree
      crows.forEach((c) => {
        const a = t * (0.45 + c.idx * 0.05) + c.idx * 0.8;
        c.mesh.position.set(
          fallenCenter[0] + Math.cos(a) * c.r,
          c.h + Math.sin(a * 2.2),
          fallenCenter[1] + Math.sin(a) * (c.r * 0.86)
        );
        c.mesh.rotation.y = -a;
        c.mesh.scale.y = 1 + Math.sin(t * 9 + c.idx) * 0.45;
      });

      // Mist drift
      const mistOp = (0.14 + atm.cloudCov * 0.16 + (weather === 'Fog' ? 0.25 : 0)) * (1 - atm.night * 0.35);
      mists.forEach((m) => {
        m.sp.position.x = ((m.sp.position.x + m.speed * dt + 90) % 180) - 90;
        m.mat.opacity = mistOp;
        m.mat.color.copy(atm.fogColor);
      });

      // Rising Chai & Diner steam
      steam.forEach((sm) => {
        const p = (sm.phase + t * 0.22) % 1;
        sm.sp.position.set(dinerX - 1.5 + Math.sin(p * 5) * 0.55, 4.6 + p * 5.2, -11.0 + p * 0.8);
        const sz = 1.9 + p * 3.4;
        sm.sp.scale.set(sz, sz, 1);
        sm.mat.opacity = (1 - p) * 0.30;
      });

      // Fireflies
      const fp = ffGeo.attributes.position;
      for (let i = 0; i < fireflyCount; i++) {
        const b = ffBase[i];
        fp.setXYZ(i, b.x + Math.sin(t * 0.7 + b.ph) * 1.4, b.y + Math.sin(t * 1.3 + b.ph) * 0.45, b.z + Math.cos(t * 0.6 + b.ph) * 1.2);
      }
      fp.needsUpdate = true;
      ffMat.opacity = atm.night > 0.32 ? atm.night * 0.88 : 0;

      // Rain
      rainMat.opacity = atm.rainAmt * 0.42;
      if (atm.rainAmt > 0.05) {
        rainLines.position.y = -((t * 32) % 24) + 12;
      }
    },
  };
}
