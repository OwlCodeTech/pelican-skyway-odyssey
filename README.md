# 鹈鹕天际骑行记 · Pelican Skyway Odyssey 3D

[![Deploy to GitHub Pages](https://github.com/OwlCodeTech/pelican-skyway-odyssey/actions/workflows/deploy.yml/badge.svg)](https://github.com/OwlCodeTech/pelican-skyway-odyssey/actions/workflows/deploy.yml)

![Pelican Skyway Odyssey Poster](./public/assets/poster.jpg)

A whimsical, studio-grade interactive 3D WebGL experience built with **Three.js + TypeScript + Vite**, combining real-time procedural graphics, inverse kinematics, Verlet cloth physics, custom GLSL shaders, procedural Web Audio synthesis, and AI-generated art & Chinese voice lines.

## Highlights

- **Analytical 2-Bone Inverse Kinematics (`src/ik.ts`)** — Exact law-of-cosines solver locking both webbed orange feet squarely onto the counter-rotated bicycle pedals across every crank angle.
- **Verlet Cloth & Soft-Body Physics (`src/physics.ts`)** — 16-segment crimson aviator scarf, rear fluttering pennant flag, and a deformable gular pouch that jiggles on landings and visually bulges with caught golden sky-fish.
- **Vintage Sage-Green & Brushed-Brass Bicycle (`src/bicycle.ts`)** — Clearcoat diamond lugged frame, 24-spoke tensioned wheels with dynamic blur discs, moving instanced roller chain links, riveted leather saddle & saddlebags, woven wicker front basket with rolled maps & wildflowers, brass dynamo headlamp, and functional bell with expanding acoustic wave ring.
- **Custom GLSL Shaders (`src/shaders.ts`)** — Rayleigh/Mie atmospheric sky dome with sun halo, twinkling stars & animated aurora borealis curtains, billowing FBM cloud sea below the viaduct, holographic boost rings, and cascading mist waterfalls.
- **Floating Sky-Archipelago World (`src/world.ts`, `src/track.ts`)** — Closed 3D Catmull-Rom stone arch viaduct soaring past windmill islands, cherry blossoms, hot-air balloons, orbiting seabirds, and a sweeping observatory lighthouse beacon.
- **AI-Generated Art & Voice + Procedural Music (`src/audio.ts`)** — Custom illustrated poster & brass enamel headbadge artwork, Chinese captain TTS voice clips (`gemini-3.8-flash-tts`), velocity-reactive wind bed, bell/squawk/catch SFX, and a joyful Lydian procedural music sequencer.
- **Interactive Gameplay & 6 Camera Modes** — Director auto-sweeps, Chase, Side IK Hero, Wingtip portrait, First-Person Cockpit, and free OrbitControls; 4 time-of-day moods, 3 weather modes, sky-fish catching with combos, boost rings, and high-res PNG Photo Mode.

## Controls

| Key | Action |
| --- | --- |
| `W` / `S` or `↑` / `↓` | Adjust cruise speed |
| `A` / `D` or `←` / `→` | Steer lanes (switches to Manual mode) |
| `Space` | Jump |
| `Shift` | Turbo gust boost |
| `B` | Ring brass bell (scatters seabirds!) |
| `Q` | Pelican squawk |
| `1` – `6` | Switch camera presets |
| `P` | Photo mode & download PNG snapshot |
| `M` | Toggle mute |

## Local Development

```bash
npm install
npm run dev
npm run build
```
