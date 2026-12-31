# Kali Marg v2 — Cinema PBR Edition

Atmospheric **FROM (MGM+)**-inspired Indian Himalayan hill town 3D simulation built with **Three.js (`0.188.0`)**, **GSAP (`3.15.1`)**, **UnrealBloomPass**, and **Vite (`8.4.6`)**.

- **Live Demo (GitHub Pages):** https://priyasingh1260-dotcom.github.io/kali-marg/
- **Editable Source:** [`src/`](src/) (`textures.js`, `terrain.js`, `houses.js`, `nature.js`, `main.js`, `style.css`)

## Screenshots

| Misty Morning | Golden Hour |
|---|---|
| ![Morning](screenshots/v2_morning.png) | ![Golden Hour](screenshots/v2_golden.png) |

| Deep Night | Rainy Midnight (Lighthouse Beam) |
|---|---|
| ![Night](screenshots/v2_night_fixed.png) | ![Rainy Night](screenshots/kali_marg_smoke_night.png) |

![Blueprint Town Map](screenshots/v2_map.png)

## Features
- **Cinema PBR Pipeline:** `ACESFilmicToneMapping`, `RoomEnvironment` IBL, half-resolution `UnrealBloomPass` + `OutputPass`, `PCFShadowMap`.
- **Custom GLSL Shaders:** Atmospheric Rayleigh + FBM cloud + twinkling starfield sky dome, soft radial/Fresnel volumetric god-ray beams (Lighthouse & car headlights), Brundles Lake ripple/Fresnel water shader with rain splash rings.
- **Procedural Indian Valley:** Wet asphalt normal + puddle roughness maps, weathered plaster, Mangalore terracotta tiles, solar panels, Sintex tanks, 13 Indian houses + hilltop Colony Kothi + glass greenhouse, Chai & Diner (neon + steam), Police Chowki (tricolor waving flag + blue beacon + jeep), Swasthya Clinic, Prathmik School, Chhota Mandir, Kali Petrol Pump, Fallen Tree + circling crows, Radio Tower, Hidden Lighthouse, 3 Farway Trees, Stone Talisman Hut, Car Graveyard, and 420 instanced multi-tier deodar pines.
- **Controls:** 12 GSAP camera presets, Auto-Tour, 24h cycle slider, weather (`Mist` / `Rain` / `Fog` / `Clear`), Web Audio ambience, interactive Blueprint Town Map (`M`), `WASD` walk/glide, collapsible `Inspector` (`lil-gui` + `stats.js`).

## Local Development
```bash
npm install
npm run dev      # http://127.0.0.1:5173
npm run build    # production build -> dist/
npm run test:e2e # Playwright Chromium smoke test
```
