# Satellite Tracker

**English** · [日本語](README.ja.md)

A static web dashboard for tracking satellites, checking their position and viewing estimated naked-eye visibility and upcoming passes from an observer location.

## Run locally

Install Node.js 22 or later and run the following from the repository root.

```sh
npm start
```

Open http://localhost:8080 in your browser. On Windows PowerShell, use `npm.cmd start` if script execution is blocked. You can also run `node server.js` directly.

An internet connection is required for the external libraries, map tiles and CelesTrak data.

## Deploy with GitHub Pages

In the repository, open **Settings → Pages → Build and deployment**. Select **Deploy from a branch**, choose the desired branch and its root folder, then save. No build step is required. Geolocation requires HTTPS or localhost.

## Usage

Select a satellite to fetch its two-line element set (TLE) from CelesTrak. If fetching fails, retry or enter a checksum-valid TLE in the orbit data panel. Changing the satellite selection replaces manually entered data.

Set the observer location using latitude, longitude and altitude in kilometers, or request your current location.

## Calculations and limitations

Satellite positions use SGP4 through satellite.js. Sun positions and Earth shadows are approximations. A visibility candidate requires an elevation of at least 10°, a solar elevation of −6° or lower at the observer, and a satellite outside Earth's shadow.

The forecast samples the next 24 hours at 30-second intervals. Weather, satellite brightness and obstructions are not modeled. Actual visibility is not guaranteed. Older TLEs generally produce larger errors.

The app does not send observer coordinates to CelesTrak. Map tile requests reveal the viewed map area to the tile provider. TLEs are cached only for the current session.

## Development

```sh
npm run check
```

This runs syntax checks and unit tests. GitHub Actions runs the same checks on pushes and pull requests.

- `src/astro.js` — orbital, visibility and forecast calculations
- `src/app.js` — interface, map and data fetching
- `src/style.css` — responsive styling
- `tests/` — unit tests

## External services

The app loads Leaflet 1.9.4 and satellite.js 5.0.0 from CDNs. It uses CARTO / OpenStreetMap map tiles and CelesTrak orbital data. Review the respective service terms before use.

