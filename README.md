# FlapMaps — 1950s Airfield VFR Flight & GPS

Universal Waze-style VFR navigator for Part 103 ultralights, paramotors, light helicopters, LSA/MOSAIC, and GA aircraft.

## Quick Local Run
1. Install dependencies: `npm install`
2. Copy `.env.example` to `.env.local` and paste your Supabase URL + Publishable/Anon Key.
3. Run locally: `npm run dev` (or `npx vercel dev` to also run the live `/api/flight-data` FAA/NOAA proxy locally).
4. Push to GitHub and import into Vercel to go live!
