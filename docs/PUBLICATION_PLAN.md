# Experimental publication plan

**Candidate:** MaterialLab `v0.1.0-experimental`

**Planned repository:** `Elitoow/materiallab`

**Planned Pages URL:** <https://elitoow.github.io/materiallab/>

**Status:** private candidate; publication and deployment are not authorized in this phase.

## Candidate release gates

- Owner authorization for MIT was received for project-owned code and synthetic examples; the root `LICENSE` is now applied. Keep all third-party notices separate.
- Review dependency attribution and confirm the intended redistribution bundle. Keep third-party licenses distinct.
- Run unit/server and Chromium tests on the exact source commit.
- Build the Pages subpath, validate referenced assets, and verify the GitHub Pages artifact.
- Inspect the exact public archive and its complete Git history for private reports, historical assets, credentials, machine-specific paths, and user files.
- Verify screenshots show only the synthetic demo collection.

## CI and Pages design

`.github/workflows/ci.yml` runs unit/server tests, Chromium validation for root and `/materiallab/`, and a static-artifact check. `pages.yml` separates the build artifact from deployment and uses the same named artifact in both jobs. It is a prepared workflow only; this candidate has no remote repository and has not been deployed.

## Release contents

The public candidate archive should contain the app, source, tests, public documentation, dependency notices, and synthetic UI captures. Private provenance and licensing reports, local recovery inventory, environment-specific paths, and internal logs are excluded. Include a SHA-256 sums file for the exact candidate archive and capture archive.

## Current state

This document describes a ready local candidate, not a publication result. Repository, remote CI, Pages deployment, and release remain uncreated until the owner's separate final publication authorization.
