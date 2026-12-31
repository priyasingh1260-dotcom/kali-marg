import * as THREE from 'three';

export function seeded(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

function makeCanvasTex(w, h, drawFn, { repeat = true, srgb = true, rx = 1, ry = 1 } = {}) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  drawFn(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.repeat.set(rx, ry);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

// Generate a tangent-space normal map from a grayscale height canvas (tileable)
function heightToNormal(heightData, w, h, strength = 2.2, repeat = true) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(w, h);
  const sample = (x, y) => {
    const xx = (x + w) % w;
    const yy = (y + h) % h;
    return heightData[yy * w + xx];
  };
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (sample(x + 1, y) - sample(x - 1, y)) * strength;
      const dy = (sample(x, y + 1) - sample(x, y - 1)) * strength;
      let nx = -dx, ny = -dy, nz = 1.0;
      const l = Math.hypot(nx, ny, nz) || 1;
      const i = (y * w + x) * 4;
      img.data[i] = Math.round(((nx / l) * 0.5 + 0.5) * 255);
      img.data[i + 1] = Math.round(((ny / l) * 0.5 + 0.5) * 255);
      img.data[i + 2] = Math.round(((nz / l) * 0.5 + 0.5) * 255);
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.colorSpace = THREE.NoColorSpace;
  t.anisotropy = 4;
  return t;
}

export function createTextures() {
  // 1. Wet Damp Asphalt PBR set (Albedo + Normal + Roughness puddle mask)
  const AW = 512, AH = 512;
  const aH = new Float32Array(AW * AH);
  const rA = seeded(101);
  for (let y = 0; y < AH; y++) {
    for (let x = 0; x < AW; x++) {
      const n =
        Math.sin((x / AW) * Math.PI * 8) * Math.cos((y / AH) * Math.PI * 4) * 0.14 +
        (rA() - 0.5) * 0.55;
      aH[y * AW + x] = Math.max(0, Math.min(1, 0.5 + n * 0.6));
    }
  }
  const asphaltMap = makeCanvasTex(AW, AH, (ctx, w, h) => {
    ctx.fillStyle = '#25282c';
    ctx.fillRect(0, 0, w, h);
    const r = seeded(102);
    for (let i = 0; i < 22000; i++) {
      const v = 28 + Math.floor(r() * 34);
      ctx.fillStyle = `rgba(${v},${v + 1},${v + 3},0.65)`;
      ctx.fillRect(r() * w, r() * h, 2, 2);
    }
    // Darker damp tire tracks
    const tire = (cx) => {
      const g = ctx.createLinearGradient(cx - 48, 0, cx + 48, 0);
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(0.5, 'rgba(8,10,12,0.48)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(cx - 48, 0, 96, h);
    };
    tire(w * 0.28);
    tire(w * 0.72);
    // Crisp white shoulder stripes + weathered double-yellow center line
    ctx.fillStyle = 'rgba(222,223,216,0.92)';
    ctx.fillRect(20, 0, 10, h);
    ctx.fillRect(w - 30, 0, 10, h);
    ctx.fillStyle = 'rgba(220,176,68,0.95)';
    ctx.fillRect(w / 2 - 11, 0, 6, h);
    ctx.fillRect(w / 2 + 5, 0, 6, h);
    // Subtle cracks
    ctx.strokeStyle = 'rgba(8,9,11,0.45)';
    ctx.lineWidth = 1.6;
    for (let k = 0; k < 6; k++) {
      let cx = r() * w, cy = r() * h;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      for (let s = 0; s < 6; s++) {
        cx += (r() - 0.5) * 28;
        cy += r() * 28;
        ctx.lineTo(cx, cy);
      }
      ctx.stroke();
    }
  });
  const asphaltNormal = heightToNormal(aH, AW, AH, 1.8, true);
  // Roughness: puddles = dark (smooth mirror ~0.08), dry edges = bright (~0.75)
  const asphaltRough = makeCanvasTex(AW, AH, (ctx, w, h) => {
    ctx.fillStyle = '#b4b4b4';
    ctx.fillRect(0, 0, w, h);
    const r = seeded(103);
    for (let i = 0; i < 42; i++) {
      const px = r() * w, py = r() * h, rx = 28 + r() * 68, ry = 40 + r() * 90;
      const g = ctx.createRadialGradient(px, py, 6, px, py, Math.max(rx, ry));
      g.addColorStop(0, 'rgba(22,22,22,0.88)');
      g.addColorStop(0.6, 'rgba(55,55,55,0.45)');
      g.addColorStop(1, 'rgba(180,180,180,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(px, py, rx, ry, r() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
  }, { srgb: false });

  // 2. Side Street Asphalt (dashed white divider)
  const roadSideMap = makeCanvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#2a2e32';
    ctx.fillRect(0, 0, w, h);
    const r = seeded(109);
    for (let i = 0; i < 5500; i++) {
      const v = 32 + Math.floor(r() * 28);
      ctx.fillStyle = `rgba(${v},${v + 1},${v + 3},0.55)`;
      ctx.fillRect(r() * w, r() * h, 2, 2);
    }
    ctx.fillStyle = 'rgba(218,220,214,0.84)';
    ctx.fillRect(10, 0, 5, h);
    ctx.fillRect(w - 15, 0, 5, h);
    ctx.fillStyle = 'rgba(206,206,200,0.78)';
    for (let y = 14; y < h; y += 64) ctx.fillRect(w / 2 - 2, y, 4, 30);
  });

  // 3. Weathered Indian Stucco Plaster (Albedo + Normal)
  const PW = 256, PH = 256;
  const pH = new Float32Array(PW * PH);
  const rP = seeded(302);
  for (let i = 0; i < PW * PH; i++) pH[i] = 0.5 + (rP() - 0.5) * 0.42;
  const plasterMap = makeCanvasTex(PW, PH, (ctx, w, h) => {
    ctx.fillStyle = '#ebe6dc';
    ctx.fillRect(0, 0, w, h);
    const r = seeded(303);
    for (let i = 0; i < 6500; i++) {
      const v = 202 + Math.floor(r() * 44);
      ctx.fillStyle = `rgba(${v},${v - 3},${v - 8},0.48)`;
      ctx.fillRect(r() * w, r() * h, 2, 2);
    }
    // Rain weathering streaks dripping under parapet
    const gt = ctx.createLinearGradient(0, 0, 0, 68);
    gt.addColorStop(0, 'rgba(38,32,26,0.46)');
    gt.addColorStop(1, 'rgba(38,32,26,0)');
    ctx.fillStyle = gt;
    ctx.fillRect(0, 0, w, 68);
    for (let i = 0; i < 48; i++) {
      ctx.fillStyle = `rgba(38,32,26,${0.06 + r() * 0.13})`;
      ctx.fillRect(r() * w, 0, 2 + r() * 6, 24 + r() * 82);
    }
    // Monsoon damp plinth band at bottom
    const gb = ctx.createLinearGradient(0, h - 56, 0, h);
    gb.addColorStop(0, 'rgba(30,28,24,0)');
    gb.addColorStop(1, 'rgba(26,25,21,0.58)');
    ctx.fillStyle = gb;
    ctx.fillRect(0, h - 56, w, 56);
  }, { repeat: false });
  const plasterNormal = heightToNormal(pH, PW, PH, 1.6, false);

  // 4. Mangalore Terracotta Porch Tiles (Albedo + Normal)
  const TW = 128, TH = 128;
  const tH = new Float32Array(TW * TH);
  for (let y = 0; y < TH; y++) {
    for (let x = 0; x < TW; x++) {
      const wave = Math.sin((x / 16) * Math.PI * 2) * 0.4 + 0.5;
      const step = (y % 22 < 3) ? -0.35 : 0;
      tH[y * TW + x] = Math.max(0, Math.min(1, wave + step));
    }
  }
  const tileMap = makeCanvasTex(TW, TH, (ctx, w, h) => {
    ctx.fillStyle = '#6f3224';
    ctx.fillRect(0, 0, w, h);
    for (let ix = 0; ix < w; ix += 16) {
      const g = ctx.createLinearGradient(ix, 0, ix + 16, 0);
      g.addColorStop(0, '#3f1b13');
      g.addColorStop(0.5, '#964935');
      g.addColorStop(1, '#391811');
      ctx.fillStyle = g;
      ctx.fillRect(ix, 0, 16, h);
    }
    for (let iy = 0; iy < h; iy += 22) {
      ctx.fillStyle = 'rgba(18,7,4,0.48)';
      ctx.fillRect(0, iy, w, 3);
    }
  }, { rx: 3, ry: 1.5 });
  const tileNormal = heightToNormal(tH, TW, TH, 3.2, true);

  // 5. Sidewalk, B&W Kerbstone, Solar, Grass, Door, Window, Bark
  const sidewalkMap = makeCanvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#8b8d88';
    ctx.fillRect(0, 0, w, h);
    const r = seeded(205);
    for (let i = 0; i < 4500; i++) {
      const v = 108 + Math.floor(r() * 48);
      ctx.fillStyle = `rgba(${v},${v + 1},${v - 1},0.32)`;
      ctx.fillRect(r() * w, r() * h, 2, 2);
    }
    ctx.strokeStyle = 'rgba(42,44,42,0.52)';
    ctx.lineWidth = 3;
    for (let i = 0; i <= w; i += 64) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, h); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(w, i); ctx.stroke();
    }
  });

  const kerbMap = makeCanvasTex(128, 32, (ctx, w, h) => {
    ctx.fillStyle = '#c9c8c0';
    ctx.fillRect(0, 0, w / 2, h);
    ctx.fillStyle = '#1f2225';
    ctx.fillRect(w / 2, 0, w / 2, h);
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.fillRect(0, h - 7, w, 7);
  });

  const grassMap = makeCanvasTex(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#263720';
    ctx.fillRect(0, 0, w, h);
    const r = seeded(404);
    for (let i = 0; i < 24000; i++) {
      const g = 38 + Math.floor(r() * 46);
      ctx.fillStyle = `rgb(${Math.floor(g * 0.70)},${g},${Math.floor(g * 0.48)})`;
      ctx.fillRect(r() * w, r() * h, 2 + r() * 2, 2 + r() * 2);
    }
    for (let i = 0; i < 36; i++) {
      ctx.fillStyle = 'rgba(18,24,14,0.28)';
      ctx.beginPath();
      ctx.arc(r() * w, r() * h, 14 + r() * 34, 0, Math.PI * 2);
      ctx.fill();
    }
  }, { rx: 22, ry: 22 });

  const solarMap = makeCanvasTex(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#12243d';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#7f9cb9';
    ctx.lineWidth = 2;
    for (let i = 0; i <= w; i += 32) { ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, h); ctx.stroke(); }
    for (let j = 0; j <= h; j += 32) { ctx.beginPath(); ctx.moveTo(0, j); ctx.lineTo(w, j); ctx.stroke(); }
    ctx.strokeStyle = '#c8cfd4';
    ctx.lineWidth = 6;
    ctx.strokeRect(2, 2, w - 4, h - 4);
  }, { repeat: false });

  const doorMap = makeCanvasTex(64, 128, (ctx, w, h) => {
    ctx.fillStyle = '#362014';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#4c2f1d';
    ctx.fillRect(8, 10, 20, 44); ctx.fillRect(36, 10, 20, 44);
    ctx.fillRect(8, 66, 20, 50); ctx.fillRect(36, 66, 20, 50);
    ctx.strokeStyle = '#21120a'; ctx.lineWidth = 3; ctx.strokeRect(2, 2, w - 4, h - 4);
    ctx.fillStyle = '#c39e4c'; ctx.beginPath(); ctx.arc(w - 10, 64, 3.2, 0, Math.PI * 2); ctx.fill();
  }, { repeat: false });

  const winFrameMap = makeCanvasTex(128, 128, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(10,16,22,0.52)';
    ctx.fillRect(10, 10, w - 20, h - 20);
    ctx.fillStyle = 'rgba(68,52,38,0.44)';
    ctx.fillRect(10, 10, 18, h - 20);
    ctx.fillRect(w - 28, 10, 18, h - 20);
    const g = ctx.createLinearGradient(10, 10, w - 20, h - 20);
    g.addColorStop(0, 'rgba(182,205,220,0.34)');
    g.addColorStop(0.55, 'rgba(110,130,145,0.06)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(10, 10, w - 20, h - 20);
    ctx.strokeStyle = '#141618';
    ctx.lineWidth = 3.5;
    for (let ix = 32; ix < w - 16; ix += 22) { ctx.beginPath(); ctx.moveTo(ix, 10); ctx.lineTo(ix, h - 10); ctx.stroke(); }
    for (let iy = 42; iy < h - 16; iy += 34) { ctx.beginPath(); ctx.moveTo(10, iy); ctx.lineTo(w - 10, iy); ctx.stroke(); }
    ctx.strokeStyle = '#2b1c12';
    ctx.lineWidth = 14;
    ctx.strokeRect(4, 4, w - 8, h - 8);
  }, { repeat: false });

  const mistMap = makeCanvasTex(128, 128, (ctx, w, h) => {
    const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
    g.addColorStop(0, 'rgba(220,228,232,0.34)');
    g.addColorStop(0.55, 'rgba(200,210,215,0.14)');
    g.addColorStop(1, 'rgba(200,210,215,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }, { repeat: false });

  const haloMap = makeCanvasTex(128, 128, (ctx, w, h) => {
    const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
    g.addColorStop(0, 'rgba(255,255,255,0.92)');
    g.addColorStop(0.28, 'rgba(255,240,200,0.40)');
    g.addColorStop(0.65, 'rgba(255,215,155,0.10)');
    g.addColorStop(1, 'rgba(255,215,155,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }, { repeat: false });

  const sign = (bg, bd, txt, fg, sub = '') =>
    makeCanvasTex(512, 128, (ctx, w, h) => {
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
      if (sub) { ctx.fillStyle = sub; ctx.fillRect(0, h / 2, w, h / 2); }
      ctx.strokeStyle = bd;
      ctx.lineWidth = 8;
      ctx.strokeRect(6, 6, w - 12, h - 12);
      ctx.fillStyle = fg;
      ctx.font = '600 44px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(txt, w / 2, h / 2 + 2);
    }, { repeat: false });

  const milestoneMap = makeCanvasTex(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#d89c2e'; ctx.fillRect(0, 0, w, h * 0.38);
    ctx.fillStyle = '#ece9e0'; ctx.fillRect(0, h * 0.38, w, h * 0.62);
    ctx.fillStyle = '#1c1d1f'; ctx.font = 'bold 18px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('KALI MARG', w / 2, 34);
    ctx.font = 'bold 34px sans-serif';
    ctx.fillText('0 KM', w / 2, 92);
  }, { repeat: false });

  const warnMap = makeCanvasTex(128, 128, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#cfa032';
    ctx.beginPath(); ctx.moveTo(w / 2, 8); ctx.lineTo(w - 8, h / 2); ctx.lineTo(w / 2, h - 8); ctx.lineTo(8, h / 2); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#1d1b16'; ctx.lineWidth = 6; ctx.stroke();
    ctx.fillStyle = '#1d1b16'; ctx.font = 'bold 44px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('!', w / 2, h / 2 + 2);
  }, { repeat: false });

  return {
    asphaltMap, asphaltNormal, asphaltRough, roadSideMap,
    plasterMap, plasterNormal, tileMap, tileNormal,
    sidewalkMap, kerbMap, grassMap, solarMap, doorMap, winFrameMap,
    mistMap, haloMap, milestoneMap, warnMap,
    signs: {
      diner: sign('#1b1312', '#d4633a', 'CHAI & DINER', '#f4d69c'),
      police: sign('#172c48', '#dcd8cc', 'POLICE CHOWKI', '#f2eee4', '#7a2525'),
      clinic: sign('#1c5036', '#e4ece6', 'SWASTHYA CLINIC', '#f4f7f4'),
      school: sign('#1f324b', '#e5dfd0', 'PRATHMIK SCHOOL', '#f2eee4'),
      fuel: sign('#a63022', '#f0e6d2', 'KALI PETROL', '#ffffff'),
      kothi: sign('#1e1b17', '#cfa95e', 'COLONY KOTHI', '#f0d491'),
    },
  };
}
