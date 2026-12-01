# WeatherWear 👗☁️

A weather-based, gamified fashion stylist. Pick a city, an occasion and a style, and WeatherWear builds 3–5 outfits from a 21-piece wardrobe using **live Open-Meteo weather**, scores them out of 100, and rewards you with coins, XP, levels and badges.

## Run locally

Requires Node.js 22.5+ (built-ins only, **no `npm install`**). The 21 product photos are committed in `public/img`.

```bash
node src/server.mjs           # http://localhost:3000
node scripts/fetch-images.mjs # optional: re-download the photos (needs internet; macOS `sips` for resizing)
```

Set `PORT` to change the port, `WW_DB` to change the database file (default `data/weatherwear.db`).

## Stack note

The brief asked for React + Spring Boot + H2. The build machine has no Java and cannot download npm/Maven packages, so this version uses a dependency-free equivalent with the same architecture (REST API + embedded SQL database + SPA):

| Brief | This build |
|---|---|
| Spring Boot REST API | Node `node:http` server (`src/server.mjs`) |
| H2 database | SQLite via `node:sqlite` (`data/weatherwear.db`) |
| React + CSS | Vanilla JS SPA + modern CSS (`public/`) |
| Open-Meteo | Open-Meteo geocoding + forecast (server side, 5-min cache) |

## Wardrobe data

The 21 items are **real products with real photographs** from the Hugging Face dataset [`benitomartin/fashion-product-images-small-900x1200`](https://huggingface.co/datasets/benitomartin/fashion-product-images-small-900x1200) (the Kaggle *Fashion Product Images* dataset). `src/catalogue.mjs` records each item's dataset row (`hfId`, `hfOffset`); `scripts/fetch-images.mjs` downloads and resizes the photos into `public/img/*.jpg`. Product names, colours and seasons come from the dataset; the occasion / weather / style tags are hand-assigned for the recommendation engine.

> The dataset carries no explicit licence (its products appear to be scraped from a retailer catalogue). Use these photos for demos only and verify licensing before any public or commercial use.

## Features

- Pages: Dashboard, My Wardrobe, Outfit Recommendations, Daily Challenge, My Rewards, My Profile.
- Flow: city / current location → live weather → occasion → style → **Generate My Outfit** → regenerate any time.
- Scoring (100): weather 40, occasion 30, colour 15, style 15, with a per-outfit explanation.
- Daily challenge: +50 coins, +20 if score > 80, +50 if perfect; one claim per day (server enforced).
- 5 levels by XP, 5 badges, favourites, styling history – all persisted.

## API

`GET /api/meta` · `/api/geocode?name=` · `/api/weather?lat&lon` · `/api/wardrobe[?category=]` · `/api/wardrobe/:id` · `POST /api/recommendations` · `GET /api/profile` · `GET|POST /api/favourites` · `DELETE /api/favourites/:id` · `POST /api/favourites/remove-by-items` · `GET /api/challenge` · `POST /api/challenge/complete`
