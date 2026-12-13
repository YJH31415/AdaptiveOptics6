# Adaptive Optics Simulator

A browser-based educational simulator for atmospheric turbulence, Shack-Hartmann wavefront sensing, deformable-mirror correction, and point-spread functions.

## Status

This is an educational first release. The AO calculation is performed locally in the browser. The sky panel embeds the official Stellarium Web application and synchronizes the selected observation date/time (converted from browser-local time to UTC), latitude, longitude, and selected bright-star target through Stellarium Web URL parameters. A cross-origin iframe cannot expose Stellarium's internal click events, so selecting an object inside the Stellarium frame does not update the local target selector.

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

- The current target list is a small built-in bright-star catalogue. Its selected target is opened in Stellarium Web using the `/skysource/` route. Arbitrary objects clicked inside the external Stellarium iframe are not imported into this app because of same-origin browser security restrictions.
- Stellarium synchronization uses documented-in-practice URL parameters (`date`, `lat`, `lng`, `elev`), not a live JavaScript API connection. The iframe reloads after a short debounce when observation settings change.
- Atmospheric dispersion, scintillation, multi-layer tomography, guide-star anisoplanatism, photon/read noise, proper motion/precession, and a calibrated instrument model are outside this first release.
- The Fourier phase screen is a finite sampled approximation; it should not be interpreted as a full atmospheric propagation model.

## Attribution and licensing

The project uses the Stellarium Web site as an external observing reference. Stellarium Web Engine is a separate embeddable JavaScript/WebGL project; consult its [source repository](https://github.com/Stellarium/stellarium-web-engine) and [AGPL-3.0 license](https://github.com/Stellarium/stellarium-web-engine/blob/master/LICENSE-AGPL-3.0.txt) before bundling or modifying its engine assets. This repository does not redistribute those engine assets.

## Project structure

- `src/astro/`: coordinate transforms and star catalogue
- `src/ao/`: phase screen, FFT, wavefront sensor, reconstructor, PSF
- `src/components/`: user interface and visualizations
- `.github/workflows/deploy.yml`: GitHub Pages deployment
