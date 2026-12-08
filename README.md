# F1 Race Strategist — Pit Wall Exhibition Simulator

An interactive, browser-based Formula-style motorsport strategy simulator designed for live school exhibitions. Visitors act as Chief Race Strategist on the pit wall, managing tyre compounds, pit windows, weather radar, and Safety Car events over a 20-lap race against an independent AI rival.

---

## Quick Start

1. Download or clone the `F1-Race-Strategist/` folder.
2. Double-click `index.html` to open it in any modern web browser (Chrome, Edge, Firefox, or Safari).
3. No internet connection, Node.js server, build step, or API keys are required.

---

## Project File Architecture

- **`index.html`**: Semantic layout for the Pre-Race Setup screen, Live Pit Wall Dashboard, SVG Circuit Telemetry Map, Strategy Console, Team Radio, Race Log, and Post-Race Strategy Debrief.
- **`style.css`**: Responsive motorsport broadcast styling featuring a Cherry Red (`#E10600`), Near-Black (`#101012`), Dark Charcoal (`#19191D`), and White (`#F5F5F5`) visual identity.
- **`simulator.js`**: Core deterministic-logic race simulation engine modeling tyre wear curves, compound pace offsets, weather grip penalties, pit-lane time deltas, and Safety Car neutralization.
- **`strategist.js`**: Rule-based AI rival strategist (`Rookie`, `Race-ready`, `Expert`) and contextual Race Engineer radio generator.
- **`audio.js`**: Zero-dependency Web Audio API synthesizer producing optional engine ambience, race-start tones, pit-stop alerts, hazard warnings, and chequered-flag chimes.
- **`app.js`**: Event handling, state synchronization, live strategy previews, SVG car marker animation, and post-race debrief analytics.

---

## How the Simulation Works

- **Grid & Format**: 20 laps. The player begins in **P2** (`+1.500s`) and the AI rival starts on pole in **P1** (`0.000s`).
- **Tyre Compounds**:
  - **Soft (`S`)**: Fastest raw dry pace (`-1.15s` offset), rapid degradation (`~7.4%/lap`).
  - **Medium (`M`)**: Balanced dry pace (`-0.45s` offset), moderate wear (`~4.8%/lap`).
  - **Hard (`H`)**: Durable stint tyre (`+0.25s` offset), low wear (`~3.1%/lap`).
  - **Intermediate (`I`)**: Optimal for Damp and Light Rain tracks.
  - **Wet (`W`)**: Essential for Heavy Rain / standing water.
- **Tyre Degradation & Cliff**: As tyre health drops, lap times gradually slow. Below a compound's cliff threshold (`28%–42%`), lap-time loss accelerates sharply.
- **Pit Stops**: Boxing resets tyre age to `0` and restores health to `100%`, at a cost of **18.5 seconds** under Green Flag conditions or **10.5 seconds** during a Safety Car.
- **Weather & Grip Penalties**: Running slick tyres in rain incurs heavy time penalties (`+7.5s` in Light Rain, `+14.5s` in Heavy Rain), while running wet-weather tyres on dry asphalt causes overheating and rapid wear.

*(Note: This is an educational strategy game using balanced arcade-simulation parameters and does not represent real-world Formula 1 telemetry or physics.)*

---

## Exhibition Testing Checklist

1. **Pre-Race Configuration**: Verify all four teams, starting tyres, difficulty modes, and weather presets launch cleanly into Lap 1.
2. **Pit Stop Execution**: Check **Box This Lap**, select a new compound, and click **Confirm & Run Next Lap**. Confirm pit-lane time loss is applied, tyre health resets to `100%`, and pit count increments.
3. **Weather & Radar Response**: Start a race in **Changeable** weather, watch the radar indicator (`RAIN IN 1 LAP`), and test switching between slicks and Intermediates/Wets.
4. **Audio Toggle**: Click **Audio Off / On** in the top-right header to verify Web Audio tones play smoothly without console errors.
5. **20-Lap Completion & Restart**: Complete all 20 laps to verify the **Final Classification** and **Strategy Debrief** appear, then test both **Race Again** and **New Race** buttons without refreshing the browser.