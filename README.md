# CRUCIX NEPAL

![node](https://img.shields.io/badge/node-22%2B-4c9a2a) ![license](https://img.shields.io/badge/license-AGPLv3-2b6cb0) ![dependencies](https://img.shields.io/badge/dependencies-1%20(express)-d2691e) ![OSINT sources](https://img.shields.io/badge/OSINT%20sources-16-1a1a1a?labelColor=1a1a1a&color=17becf) ![docker](https://img.shields.io/badge/docker-ready-2b6cb0)

![Dashboard](assets/Dashboard.png)

An open-source OSINT intelligence terminal for **Nepal**: one screen fusing seismic activity, monsoon flood gauges, wildfire detections, air quality, NEPSE & forex, global macro, protest/unrest tracking, health alerts, humanitarian reports, airspace, and the national news wire — with a composite risk index, cross-source correlation signals, and optional LLM-generated watch ideas.

A country-focused derivative of [Crucix](https://github.com/calesthio/Crucix) by calesthio, released under the same **AGPL-3.0** license.

```
┌──────────────────────────────────────────────────────────────┐
│ CRUCIX NEPAL · हिमाल टर्मिनल          NPT 14:32:07  RISK 18 │
│ RISK INDEX │        NEPAL PROVINCE MAP          │ SEISMIC    │
│ SIGNALS    │   quakes · fires · rivers · aqi    │ RIVERS     │
│ IDEAS      │   flights · news · unrest          │ AQI        │
│            │────────────────────────────────────│ ECONOMY    │
│            │ WEATHER (cities + Everest region)  │ UNREST     │
│ WIRE ▸ Kathmandu Post · OnlineKhabar · GDELT · Nepali Times  │
└──────────────────────────────────────────────────────────────┘
```



## Quick start

```bash
git clone <this-repo> && cd crucix-nepal
npm install            # express is the only dependency
cp .env.example .env   # optional — runs keyless out of the box
npm start              # → http://localhost:3118
```

First sweep runs on boot (~30–60s), then every 15 minutes. The HUD updates live over SSE.

Docker:

```bash
docker compose up -d
```

## Data sources (16)

| Module | Source | Key needed | What it feeds |
|---|---|---|---|
| Quakes | USGS FDSN | no | Himalayan-arc M2.5+ 30d, map, risk index, FLASH alerts |
| Rivers | Open-Meteo Flood (GloFAS) | no | 8 major gauges (Koshi, Narayani, Karnali, Bagmati…), flood levels |
| AirQuality | Open-Meteo AQ | no | US AQI for 8 cities, Kathmandu Valley emphasis |
| Weather | Open-Meteo | no | Cities + Everest/Annapurna trek points, 72h rain/wind |
| FIRMS | NASA FIRMS | **FIRMS_MAP_KEY** (free) | Fire detections by province, fire-season signals |
| NRB | Nepal Rastra Bank | no | Official NPR forex, 7d USD drift |
| NEPSE | community mirrors | optional `NEPSE_API_URL` | Index, sub-indices (best-effort) |
| Markets | Yahoo Finance | no | USD/INR peg driver, Brent, gold, ^NSEI, VIX, BTC, rice |
| GDELT | GDELT 2.0 | no | Global media on Nepal, geocoded events |
| News | RSS ×7 | no | Kathmandu Post, OnlineKhabar, Himalayan Times, Nepali Times, Ratopati, myRepublica, Khabarhub — geotagged + urgency flags |
| ReliefWeb | UN OCHA | no | Reports + active disasters |
| WHO | Disease Outbreak News | no | Nepal + open-border regional health items |
| OpenSky | OpenSky Network | no (anon, throttled) | Aircraft over Nepal, airport attribution |
| WorldBank | World Bank API | no | Remittances %GDP, growth, inflation, tourism |
| Reddit | r/Nepal, r/NepalStock | no | Social pulse (best-effort) |
| ACLED | ACLED | **ACLED_EMAIL/PASSWORD** (free) | Protests/violence by province & district, unrest signals |

## What the keys unlock

- **No keys** → fully functional terminal: seismic, floods, AQI, weather, forex, markets, news, GDELT, humanitarian, health, airspace, social.
- **FIRMS_MAP_KEY** → fire layer + smoke/AQI cross-signal (critical in Mar–May fire season).
- **ACLED credentials** → unrest panel, map layer, political-risk signals.
- **LLM_PROVIDER/API_KEY** → replaces rule-based watch ideas with model-written theses each sweep (8 providers supported, incl. local Ollama).
- **TELEGRAM/DISCORD** → FLASH/PRIORITY push alerts (M4.5+/M5.5+ quakes, AQI 200/300+, 2×/3× flood discharge, 300+ fires, cross-signals) and Telegram bot commands `/status`, `/sweep`, `/brief`.

## Architecture

```
apis/sources/*.mjs     16 independent modules, each exports briefing()
apis/briefing.mjs      orchestrator — parallel sweep, 30s/source timeout
dashboard/inject.mjs   synthesize() → risk index, cross-signals, markers, ticker, ideas
server.mjs             Express + SSE on :3118, sweep loop, alert engine, bots
dashboard/public/
  himal.html           self-contained HUD (D3, no build step)
  nepal-provinces.min.geojson   7 provinces (simplified, 23 KB)
  nepal-districts.min.geojson   75 districts (simplified, 50 KB)
lib/llm/               provider adapters (from upstream Crucix)
lib/alerts/            Telegram + Discord (from upstream Crucix)
```

Design rules inherited from upstream: pure ESM, Node 22+, **express is the only npm dependency**, every source degrades gracefully (a dead API never kills the sweep), all output is structured JSON in `runs/`.

CLI use without the server:

```bash
npm run sweep    # one full sweep → runs/latest.json
npm run inject   # synthesize latest sweep → stdout JSON
```

## Endpoints

- `GET /` — the HUD
- `GET /api/data` — latest synthesized payload
- `GET /api/health` — uptime, sweep status, source counts
- `GET /events` — SSE stream (`{type:'update', data}`)
- `POST /api/sweep` — trigger a sweep now

## Geodata

Province and district boundaries from [mesaugat/geoJSON-Nepal](https://github.com/mesaugat/geoJSON-Nepal), simplified (~0.01° tolerance) and vendored so the map works offline. Note: boundaries reflect the 75-district era; for the current 77-district set, swap in a newer file with the same `DISTRICT` property.

## Disclaimer

This is a situational-awareness hobby tool aggregating public feeds. It is **not** a substitute for official warnings — for life-safety decisions follow Nepal DHM (hydrology/weather), NEOC (emergency), and the National Seismological Centre.

## License

AGPL-3.0, same as upstream [Crucix](https://github.com/calesthio/Crucix). If you run a modified version as a network service, you must offer its source to users.
