# Experimental publication record

**Release:** MaterialLab `v0.1.0-experimental` (pre-release)

**Repository:** <https://github.com/Elitoow/materiallab>

**Live playground:** <https://elitoow.github.io/materiallab/>

**Approved baseline:** `927ad6d6ef5edf53c833bc8d978638bd866384ae` (tag `v0.1.0-experimental` remains on this commit)

**Status:** public release verified; frozen.

## Publication gates

- Owner authorization for MIT covers project-owned code and synthetic examples; the root `LICENSE` applies that license. Third-party notices remain separate.
- The exact approved source commit is published on `main` and preserved by the annotated release tag.
- Remote CI completed successfully on the approved baseline: unit/server tests, Chromium validation for root and `/materiallab/`, and static-artifact validation.
- GitHub Pages is configured for GitHub Actions. The push deployment and a manual `workflow_dispatch` both succeeded on the approved baseline.
- The live site returned HTTP 200. Chromium confirmed the concrete and brick presets, local texture processing, JSON exports, license notices, zero external requests, and no console or page errors.
- The public repository archive and Chromium captures contain the approved synthetic candidate. Private provenance and licensing reports, local recovery inventory, environment-specific paths, and internal logs are excluded.

## CI and Pages

`.github/workflows/ci.yml` runs unit/server tests, Chromium validation for root and `/materiallab/`, and a static-artifact check. `pages.yml` separates the build artifact from deployment and deploys the same uploaded `github-pages` artifact. The manual Pages run completed successfully on `927ad6d6ef5edf53c833bc8d978638bd866384ae`.

## Release contents

The pre-release attaches `MaterialLab-v0.1.0-experimental-Repository.zip`, `MaterialLab-v0.1.0-experimental-Captures.zip`, and `SHA256SUMS.txt`. The package hashes are recorded in the public manifest and were rechecked against the downloaded release assets. The private audit archive is not published.

## Known limitations

The app accepts PNG and JPEG textures; it is a material preview rather than a full glTF or engine validator. Advanced material models including displacement, transmission, clearcoat, anisotropy, subsurface scattering, and custom shader graphs are not implemented. Browser WebGL behavior depends on hardware and drivers. The production JavaScript bundle exceeds Vite's default 500 kB advisory threshold.