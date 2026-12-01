# FlowState — Build Your Focus. Build Your World.

A cyberpunk productivity RPG (Draft 1). Pomodoros build a persistent top-down city; habit missions earn XP and levels.

## Core rules
- One completed Pomodoro = exactly one new building (weighted rarity 60/25/12/3, configurable). Reset or abandoned sessions award nothing.
- Pomodoros never award XP. Only completing missions does, once per mission occurrence.
- Buildings never overlap, are saved with coordinates, and survive refreshes.

## Features
- **Focus**: timestamp-based timer (presets, custom durations, pause/resume, refresh recovery, fullscreen), session history, ambient environments with opt-in generated audio.
- **City**: Canvas top-down map with roads, plots, 23 building designs, districts that unlock as the city grows, pan/zoom, building inspection, construction animation, traffic, flying cars, day/night cycle, rain/fog/storm.
- **Missions**: daily, weekly and side quests, difficulty-based XP, measurable targets, streaks, history.
- **Progress**: levels and titles, 16 achievements, focus/mission/city analytics, heatmap and charts from real stored data.
- **Settings**: timer, rarity weights, ambience, JSON export/import, confirmed reset.
- Shortcuts: `Space` start/pause, `1`–`6` pages, `F` fullscreen, `N` new mission, `?` help.

## Run
Open `index.html` in a browser. No build step, no dependencies.

```
node --test tests/
```

## Notes
Draft 1 is plain HTML/CSS/JS (Canvas + SVG) because package downloads were unavailable. The architecture (`js/storage.js`, `js/engine.js`, `js/city.js`, `js/env.js`, `js/ui.js`, `js/pages*.js`) maps cleanly onto the suggested React/Vite structure for a later port.
