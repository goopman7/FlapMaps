# FlapMaps Cockpit & Travel Mode Update (v2)

## How to Apply This Zip to GitHub (`goopman7/FlapMaps`)
1. Unzip `FlapMaps-update-v2.zip`.
2. Open your `goopman7/FlapMaps` GitHub Codespace (or local folder).
3. Drag and drop the `src/` folder from this zip into your project root so it replaces the files inside `src/` (keeps your `package.json`, `api/flight-data.ts`, `index.html`, and `vercel.json` untouched).
4. Commit and push to `main` — Vercel will automatically build and deploy the updated site.

## Optional CARTO Basemaps Key
- The map works immediately out of the box using free OpenFreeMap vector tiles (Day: Liberty, Night: Fiord) with zero API key needed.
- If you prefer CARTO basemaps, add `VITE_CARTO_API_KEY` in Vercel -> Project Settings -> Environment Variables and redeploy.
