# MaterialLab architecture

MaterialLab is a static browser application. Vite bundles the app and the pinned Three.js runtime into local assets; no CDN is used. The Windows launcher and optional Node server serve only the local static build over loopback.

## Runtime

- `src/main.js` owns two independent material configurations, local file selection, import/export, diagnostics, and shared geometry/light controls.
- `src/pbr-viewport.js` creates one Three.js renderer and `MeshStandardMaterial` per canvas. Camera poses are synchronized by OrbitControls change events.
- `src/material-binding.js` maps each PBR role to its rendering property.
- `src/orm-mapping.js` implements packed ORM channel resolution.
- `src/material-config.js` validates bounded, path-free JSON configuration. Texture pixels are not serialized.
- `src/texture-diagnostics.js` inspects supported image headers and resource budgets before decode.
- `src/demo-material.js` generates procedural maps locally; `src/material-presets.js` describes six synthetic material setups.
- `scripts/serve-local.js` serves static files from the built `dist` root, accepts only GET/HEAD, and binds to loopback.

## Data flow and privacy

Selected PNG/JPEG files are decoded in the browser into object URLs and local WebGL textures. No application endpoint accepts file bodies. The application has no analytics and the checked-in workflow contains no remote demo assets. Browser tests watch outbound requests and reject unexpected destinations.

## Build modes

- `npm run build` produces a root-hosted static app for local use.
- `npm run build:pages` emits the same app with `/materiallab/` as the base path for a future project Pages site.
- `npm run test:browser` validates root-hosted behavior and then validates the Pages subpath build.

## Limitations

See `COMPATIBILITY.md`. The tool is a visual PBR preview, not a general glTF parser, engine exporter, or complete renderer implementation.
