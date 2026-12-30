# The Final Audit 3D

A stylized, cel-shaded Three.js endless runner set in **Gamla Stan, Stockholm** where you outrun **Skatteverket** while collecting glowing tax documents.

## Features
- **3-Lane Curved Gamla Stan Street**: Visual-only curved-world shader (straight-lane collisions), stepped-gable buildings in ochre, terracotta, cream, dusty rose, and sage green, Swedish flags mounted between windows, café awnings, lanterns, bistro tables, and an anchored Storkyrkan spire.
- **Customizable Runner (`CHARACTER` Select)**: Live orbitable 3D preview (`Front`, `3/4`, `Back`, `Run Pose`, `Random`) with automatic `localStorage` persistence for:
  - Gender (`Male`, `Female`, `Neutral`)
  - Attire (`Suit` or `Dress`)
  - Suit / Dress Colour (10 swatches)
  - Skin Colour (6 tones)
  - Hair Style (7 styles: `Quiff`, `Slicked`, `Buzz`, `Bob`, `Ponytail`, `Curly`, `Long Waves`) & Hair Colour (7 shades)
  - Facial Hair (`None`, `Stubble`, `Mustache`, `Goatee`, `Full Beard`)
- **Skatteverket Tax Officer**: Rounded cel-shaded bureaucrat chasing behind with crisp white `SKATTEVERKET` back text, balding hair fringe, thick black glasses, lanyard ID, overflowing manila audit folder, and red-stamped `AUDIT` clipboard.
- **Obstacles & Collectibles**: Red-and-white road barriers (jumpable), vintage rounded yellow delivery vans, blue-and-cream Stockholm trams on lane-aligned rails, pastry cargo bikes (`kanelbullar` & flowers), and glowing double-sided tax documents (no coins!).
- **Power-Ups & Shop**: Hoverboard Shield (`H` or tap button — absorbs 1 crash + clears obstacle + 1.2s invulnerability), Document Magnet (pulls documents across all 3 lanes), and Rooftop Jetpack (lifts you above Gamla Stan rooftops overlooking Riddarfjärden & ferry).
- **3D `.glb` Models & Modular Characters (`public/models/`)**:
  - `characters.glb`: Subdivision-sculpted Runner & Skatteverket Officer heads, 7 modular hairstyles, 4 contoured facial hair styles, sneakers, hands, and leather briefcase with live `MeshToonMaterial` customization binding and inverted-hull outlines.
  - `van.glb`, `bike.glb`, `barrier.glb`, `tram.glb`: Textured 3D Gamla Stan delivery van, Swedish pastry cargo bike, striped road sawhorse barrier, and vintage blue-and-cream Stockholm tram.
- **Postprocessing & Polish**: 4× MSAA `EffectComposer` + `UnrealBloomPass` for glowing tax documents, contact-AO shadow strips & character ground discs, cartoon footstep dust puffs, Web Audio API synthesized SFX with mute toggle, keyboard (`Arrows`/`WASD`/`Space`/`Down`/`H`/`P`/`Esc`) + mobile touch swipes, auto-pause on tab switch, `AUDITED!` game-over stamp, Boosts shop, and local Top 10 leaderboard.

## Project Structure

```text
the-final-audit-3d/
├── index.html          # Title, Character Select, HUD, Boosts, Leaderboard, Game Over overlays
├── public/models/      # Pre-built 3D .glb assets (characters, van, bike, tram, barrier)
├── src/
│   ├── assets.ts       # GLTFLoader preloader + world-curved Toon material & outline converter
│   ├── audio.ts        # Web Audio API procedural SFX synthesizer
│   ├── characters.ts   # Modular customizable RunnerRig & Skatteverket OfficerRig
│   ├── main.ts         # Game loop, EffectComposer bloom, camera, controls, collisions, dust puffs
│   ├── obstacles.ts    # Obstacles, glowing tax documents (no coins!), and power-ups
│   ├── storage.ts      # localStorage persistence (customization, boosts, Top 10 leaderboard)
│   ├── styles.css      # Comic-outlined UI styling (clear of YouCraft's 32px bottom bar)
│   ├── toon.ts         # Curved-world vertex shader + procedural facade/cobble/paver textures
│   ├── types.ts        # Shared TypeScript types & customization palettes
│   └── world.ts        # Streaming Gamla Stan street chunks, buildings, flags, cafés, Storkyrkan
├── package.json
├── tsconfig.json
└── vite.config.ts
```

## Run Locally

```bash
npm install
npm run dev
```

## Build & Deploy (YouCraft / Static Hosts)

```bash
npm run build
```

The production bundle in `dist/` is static (`base: './'`) and imports directly into **YouCraft** via GitHub repository sync (or deploys with zero backend setup to **Vercel**, **Netlify**, **Cloudflare Pages**, **GitHub Pages**, or **itch.io**).
