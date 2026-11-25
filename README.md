# 3D Floor Plan Walkthrough

A browser based, first person walkthrough of a furnished apartment. The single file build runs locally without a server after it has been generated.

## Build

Requirements: Node.js 20 or newer and npm.

```sh
npm install
npm run build
```

Open `dist/Balcony Residence - Day and Night.html` in a recent desktop browser. Use WASD or the arrow keys to walk, drag to look around, and choose rooms from the plan. The lighting controls switch between baked day and night lighting. Ambient audio is opt in.

The project uses Three.js and WebGL. The apartment model and baked lighting atlases are in `assets/`. Browser performance depends on the computer's GPU and browser.

## Development

```sh
npm run dev
```

This serves the project locally while esbuild watches the TypeScript sources.

## Project layout

- `web/` contains the browser interface and Three.js scene code.
- `assets/` contains the apartment model, lighting atlases, and source floor plan data.
- `blender/` contains Blender scripts used to prepare the scene and lighting.
