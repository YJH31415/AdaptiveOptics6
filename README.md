# Adaptive Optics Simulator

A browser-based educational simulator for atmospheric turbulence, Shack-Hartmann wavefront sensing, deformable-mirror correction, and point-spread functions.

## Status

This is an educational first release. The AO calculation is performed locally in the browser. The current sky panel links to the official Stellarium Web application and provides a small bright-star catalogue for reproducible target selection. A cross-origin iframe cannot expose Stellarium's internal click events; direct selection-event integration requires building and hosting the Stellarium Web Engine assets and using its supported API. The interface does not pretend that an external iframe click is connected.

## Run locally

```bash
npm install
npm run dev
```

## GitHub Pages

The repository is configured to build with GitHub Actions. In GitHub, open **Settings → Pages** and select **GitHub Actions** as the build and deployment source. After the workflow completes, the site is available at:

https://yjh31415.github.io/AdaptiveOptics6/

## Scientific model

- The selected bright-star catalogue entry supplies the target identity and equatorial coordinates. Its monochromatic point-source PSF is calculated with the configured pupil and wavelength; apparent magnitude is displayed but does not yet drive photon-noise modelling.
- Altitude and azimuth are calculated from right ascension, declination, observer coordinates, and UTC.
- A finite Fourier phase screen with Kolmogorov-like spatial power spectrum provides a teaching approximation of atmospheric phase turbulence.
- A Shack-Hartmann-like sensor estimates local phase slopes.
- A regularized least-squares reconstructor maps measured slopes to deformable-mirror actuator commands.
- The corrected and ideal PSFs are calculated from the pupil complex field using a 2-D FFT.
- The deformable mirror is reflective: surface displacement produces twice that optical-path change.

This is a simplified educational model, not a validated observatory-grade end-to-end AO simulator. The displayed PSFs, metrics, and matrices are calculated by the same in-browser model; they are not fabricated image filters.

## Important limitations

- The current target list is a small built-in bright-star catalogue. It does not yet ingest arbitrary objects selected inside Stellarium. The embedded Stellarium page is an external reference; same-origin browser security prevents this page from reading its internal click events.
- Atmospheric dispersion, scintillation, multi-layer tomography, guide-star anisoplanatism, photon/read noise, proper motion/precession, and a calibrated instrument model are outside this first release.
- The Fourier phase screen is a finite sampled approximation; it should not be interpreted as a full atmospheric propagation model.

## Attribution and licensing

The project uses the Stellarium Web site as an external observing reference. Stellarium Web Engine is a separate embeddable JavaScript/WebGL project; consult its [source repository](https://github.com/Stellarium/stellarium-web-engine) and [AGPL-3.0 license](https://github.com/Stellarium/stellarium-web-engine/blob/master/LICENSE-AGPL-3.0.txt) before bundling or modifying its engine assets. This repository does not redistribute those engine assets.

## Project structure

- `src/astro/`: coordinate transforms and star catalogue
- `src/ao/`: phase screen, FFT, wavefront sensor, reconstructor, PSF
- `src/components/`: user interface and visualizations
- `.github/workflows/deploy.yml`: GitHub Pages deployment
