# FlowState — Build Your Focus. Build Your World.

A cyberpunk productivity RPG. Pomodoros build a persistent waterfront city; habit missions earn XP and levels.

## Core rules
- One completed Pomodoro = exactly one new building (weighted rarity 60/25/12/3, configurable). Reset or abandoned sessions award nothing.
- Pomodoros never award XP. Only completing missions does, once per mission occurrence.
- Buildings never overlap, are saved with coordinates, and survive refreshes.

## Features
- **Focus**: timestamp-based timer (presets, custom durations, pause/resume, refresh recovery, fullscreen), session history, ambient environments with opt-in generated audio.
- **City**: An angled, orthographic harbor with dimensional architecture, elevated rail, street traffic, flying cars and changing light. Pan, zoom or select a roof or facade to inspect the focus session behind it. The same 23 architectural models appear in the city, reward reveals and collection. **Tour model district** opens a sample skyline without adding buildings or changing progress.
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
