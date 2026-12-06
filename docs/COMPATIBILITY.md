# Compatibility and known limits

## File and map support

- Base color, tangent-space normal, roughness, metallic, and ambient-occlusion maps are accepted as PNG or JPEG.
- Packed ORM is supported with R = AO, G = roughness, B = metallic. A separate map overrides the matching packed channel.
- Base color is treated as sRGB color data. Normal, roughness, metallic, and AO are treated as linear data.
- PNG/JPEG dimensions and channel headers are inspected before decode. Limits are 32 MiB per file, 4096 pixels on either dimension, and 8,388,608 aggregate pixels across loaded maps.
- Imported maps of mismatched dimensions remain usable with a diagnostic; the app does not resize or rewrite user images.
- A material settings JSON stores parameters and selected file names, not image bytes. Re-select the source images after configuration import.

## Rendering

Rendering uses Three.js `MeshStandardMaterial`, WebGL, one directional key light, one fill light, a hemisphere light, and a locally generated room environment. The displayed result is a preview and can differ from a game engine due to lighting, color management, browser, hardware, and driver.

Not implemented: full glTF validation, material export for game engines, displacement, transmission, clearcoat, anisotropy, subsurface scattering, layered materials, custom shader graphs, automatic map inference, image editing, or height-to-normal conversion.

## Browser and network

The production build is static and uses bundled dependencies. WebGL must be available. The automated validation is Chromium on the development host; other browser/GPU combinations are not certified. The selected image files are processed in the browser and are not uploaded by the application. No telemetry is included.

## Dependencies and licenses

The exact dependency graph is in `package-lock.json`. The project-owned code and original synthetic examples are licensed under MIT in `LICENSE`, as authorized by the owner. Three.js 0.187.0 is a runtime dependency under its own MIT license. Vite and Playwright are development tools; transitive packages retain their declared licenses. See `THIRD_PARTY_NOTICES.md`, `licenses/THREE-MIT.txt`, and `docs/LICENSING.md`.
