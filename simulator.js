/**
 * simulator.js
 * Deterministic-logic race simulation engine with controlled variation.
 * Models tyre compounds, degradation curves, weather grip penalties,
 * pit-lane deltas, safety car compression, and lap-by-lap race state.
 */

const RaceSimulator = (() => {
  // Configurable simulation constants
  const TOTAL_LAPS = 20;
  const BASE_LAP_TIME = 82.0; // Base dry lap time in seconds (1:22.000)
  const NORMAL_PIT_LOSS = 18.5; // Pit-lane delta under green flag
  const SC_PIT_LOSS = 10.5; // Reduced pit-lane loss under Safety Car

  // Tyre compound performance & wear parameters
  const COMPOUNDS = {
    SOFT: {
      name: "SOFT",
      code: "S",
      paceOffset: -1.15,     // Fastest dry compound
      baseWearPerLap: 7.4,   // High degradation
      cliffThreshold: 42,    // Below 42% health, lap times fall sharply
      idealWeather: ["DRY"]
    },
    MEDIUM: {
      name: "MEDIUM",
      code: "M",
      paceOffset: -0.45,     // Balanced race tyre
      baseWearPerLap: 4.8,
      cliffThreshold: 35,
      idealWeather: ["DRY"]
    },
    HARD: {
      name: "HARD",
      code: "H",
      paceOffset: 0.25,      // Slower initial pace, high durability
      baseWearPerLap: 3.1,
      cliffThreshold: 28,
      idealWeather: ["DRY"]
    },
    INTERMEDIATE: {
      name: "INTERMEDIATE",
      code: "I",
      paceOffset: 2.8,       // Built for damp / light rain tracks
      baseWearPerLap: 4.5,
      cliffThreshold: 35,
      idealWeather: ["DAMP", "LIGHT_RAIN"]
    },
    WET: {
      name: "WET",
      code: "W",
      paceOffset: 5.4,       // Built for heavy rain / standing water
      baseWearPerLap: 3.8,
      cliffThreshold: 30,
      idealWeather: ["HEAVY_RAIN"]
    }
  };

  // Weather states and grip characteristics
  const WEATHER_STATES = {
    DRY: { label: "☀️ DRY", grip: "DRY GRIP: 100%", rainIntensity: 0 },
    DAMP: { label: "⛅ DAMP", grip: "DAMP TRACK: 86%", rainIntensity: 1 },
    LIGHT_RAIN: { label: "🌦️ LIGHT RAIN", grip: "WET GRIP: 74%", rainIntensity: 2 },
    HEAVY_RAIN: { label: "🌧️ HEAVY RAIN", grip: "STANDING WATER: 60%", rainIntensity: 3 }
  };

  /**
   * Formats seconds into M:SS.mmm (e.g., 1:21.452)
   */
  function formatLapTime(seconds) {
    if (!Number.isFinite(seconds) || seconds <= 0) return "--:--.---";
    const mins = Math.floor(seconds / 60);
    const secs = (seconds % 60).toFixed(3).padStart(6, "0");
    return `${mins}:${secs}`;
  }

  /**
   * Creates a fresh race state from pre-race setup choices.
   */
  function createInitialState(config) {
    const startWeather = config.weatherMode === "Wet" ? "LIGHT_RAIN" : "DRY";
    const playerStartTyre = config.weatherMode === "Wet" ? "INTERMEDIATE" : config.startingTyre;

    // AI picks an asymmetric starting tyre on Dry/Changeable to create strategic tension
    let aiStartTyre = "MEDIUM";
    if (config.weatherMode === "Wet") {
      aiStartTyre = "INTERMEDIATE";
    } else if (config.startingTyre === "MEDIUM") {
      aiStartTyre = config.difficulty === "Expert" ? "SOFT" : "HARD";
    } else if (config.startingTyre === "SOFT") {
      aiStartTyre = "MEDIUM";
    }

    const weatherTimeline = generateWeatherTimeline(config.weatherMode);

    return {
      totalLaps: TOTAL_LAPS,
      currentLap: 1,
      isFinished: false,
      config: { ...config },
      weather: startWeather,
      weatherTimeline,
      forecastText: getForecastHint(1, weatherTimeline),
      safetyCarLapsRemaining: 0,
      safetyCarUsed: false,
      eventsLog: [],
      player: {
        name: config.team,
        isPlayer: true,
        compound: playerStartTyre,
        tyreAge: 0,
        tyreHealth: 100,
        totalTime: 1.5, // Starts in P2, +1.500s behind AI pole sitter
        lastLapTime: null,
        lapTimes: [],
        pitStops: 0,
        pitHistory: []
      },
      ai: {
        name: "Apex AI Racing",
        isPlayer: false,
        compound: aiStartTyre,
        tyreAge: 0,
        tyreHealth: 100,
        totalTime: 0.0, // Starts in P1
        lastLapTime: null,
        lapTimes: [],
        pitStops: 0,
        pitHistory: []
      }
    };
  }

  /**
   * Generates a deterministic-yet-varied 20-lap weather progression.
   */
  function generateWeatherTimeline(mode) {
    const timeline = new Array(TOTAL_LAPS + 1).fill("DRY");

    if (mode === "Dry") {
      return timeline;
    }

    if (mode === "Wet") {
      for (let lap = 1; lap <= TOTAL_LAPS; lap++) {
        timeline[lap] = lap >= 7 && lap <= 14 ? "HEAVY_RAIN" : "LIGHT_RAIN";
      }
      return timeline;
    }

    // Changeable weather: introduces a mid-race rain shower and drying phase
    const rainStart = 6 + Math.floor(Math.random() * 4); // Laps 6–9
    const peakStart = rainStart + 2;
    const rainEnd = peakStart + 3 + Math.floor(Math.random() * 2); // Laps 11–14

    for (let lap = 1; lap <= TOTAL_LAPS; lap++) {
      if (lap < rainStart - 1) {
        timeline[lap] = "DRY";
      } else if (lap === rainStart - 1) {
        timeline[lap] = "DAMP";
      } else if (lap >= rainStart && lap < peakStart) {
        timeline[lap] = "LIGHT_RAIN";
      } else if (lap >= peakStart && lap <= rainEnd) {
        timeline[lap] = "HEAVY_RAIN";
      } else if (lap === rainEnd + 1 || lap === rainEnd + 2) {
        timeline[lap] = "DAMP";
      } else {
        timeline[lap] = "DRY";
      }
    }
    return timeline;
  }

  /**
   * Provides a realistic 2-lap radar lookahead for player & AI strategy.
   */
  function getForecastHint(currentLap, timeline) {
    if (currentLap >= TOTAL_LAPS) return "FINAL LAP";
    const next1 = timeline[Math.min(TOTAL_LAPS, currentLap + 1)];
    const next2 = timeline[Math.min(TOTAL_LAPS, currentLap + 2)];
    const current = timeline[currentLap];

    if ((next1 === "LIGHT_RAIN" || next1 === "HEAVY_RAIN") && current === "DRY") {
      return "RAIN IN 1 LAP";
    }
    if ((next2 === "LIGHT_RAIN" || next2 === "HEAVY_RAIN") && current === "DRY") {
      return "RAIN IN 2 LAPS";
    }
    if (next1 === "HEAVY_RAIN" && current !== "HEAVY_RAIN") {
      return "HEAVY RAIN IMMINENT";
    }
    if (next1 === "DRY" && current !== "DRY") {
      return "TRACK DRYING SOON";
    }
    return `STABLE (${WEATHER_STATES[next1].label.replace(/^[^\s]+\s/, "")})`;
  }

  /**
   * Calculates weather mismatch penalty in seconds when running the wrong tyre.
   */
  function calculateWeatherPenalty(compound, weather) {
    const isSlick = ["SOFT", "MEDIUM", "HARD"].includes(compound);

    if (weather === "DRY") {
      if (compound === "INTERMEDIATE") return 3.6;
      if (compound === "WET") return 6.8;
      return 0;
    }

    if (weather === "DAMP") {
      if (isSlick) return 2.2;
      if (compound === "INTERMEDIATE") return 0;
      if (compound === "WET") return 1.8;
    }

    if (weather === "LIGHT_RAIN") {
      if (isSlick) return 7.5; // Slicks struggle badly in rain
      if (compound === "INTERMEDIATE") return 0;
      if (compound === "WET") return 1.1;
    }

    if (weather === "HEAVY_RAIN") {
      if (isSlick) return 14.5; // Severe aquaplaning
      if (compound === "INTERMEDIATE") return 3.4;
      if (compound === "WET") return 0;
    }

    return 0;
  }

  /**
   * Simulates a single car's lap time, tyre degradation, and pit stop execution.
   */
  function simulateCarLap(car, decision, state) {
    const isSafetyCar = state.safetyCarLapsRemaining > 0;
    const events = [];
    let pitTimeLoss = 0;

    // 1. Handle Pit Stop if ordered
    if (decision.pit) {
      const chosenCompound = COMPOUNDS[decision.compound] ? decision.compound : car.compound;
      pitTimeLoss = isSafetyCar ? SC_PIT_LOSS : NORMAL_PIT_LOSS;
      car.pitStops += 1;
      car.compound = chosenCompound;
      car.tyreAge = 0;
      car.tyreHealth = 100;
      car.pitHistory.push({
        lap: state.currentLap,
        compound: chosenCompound,
        underSC: isSafetyCar
      });
      events.push({
        type: "pit",
        text: `${car.name} boxed for ${chosenCompound} tyres (${isSafetyCar ? "SC Reduced Loss" : "-" + pitTimeLoss.toFixed(1) + "s"}).`
      });
    }

    const comp = COMPOUNDS[car.compound];

    // 2. Calculate Tyre Wear for this lap
    let wearRate = comp.baseWearPerLap;
    if (isSafetyCar) {
      wearRate *= 0.45; // Lower speed preserves rubber
    }
    // Overheating / graining penalty if running wet tyres on dry asphalt
    if (state.weather === "DRY" && (car.compound === "INTERMEDIATE" || car.compound === "WET")) {
      wearRate *= 1.85;
    }
    // Slight deterministic + micro-random variance
    const wearVariance = 0.94 + Math.random() * 0.12;
    car.tyreHealth = Math.max(5, Number((car.tyreHealth - wearRate * wearVariance).toFixed(1)));
    car.tyreAge += 1;

    // 3. Calculate Pace & Degradation Penalty
    const healthLost = 100 - car.tyreHealth;
    let degPenalty = healthLost * 0.032;
    if (car.tyreHealth < comp.cliffThreshold) {
      // Tyre "cliff" penalty when rubber is heavily worn
      degPenalty += (comp.cliffThreshold - car.tyreHealth) * 0.095;
    }

    // Fuel burn weight reduction over 20 laps (~0.04s faster per lap)
    const fuelBonus = state.currentLap * 0.045;
    const weatherPenalty = calculateWeatherPenalty(car.compound, state.weather);
    const driverMicroVariance = (Math.random() - 0.5) * 0.36; // +/- 0.18s natural lap variation

    let lapTime = BASE_LAP_TIME + comp.paceOffset + degPenalty + weatherPenalty - fuelBonus + pitTimeLoss + driverMicroVariance;

    // Under Safety Car, pack neutralizes to ~108s lap pace (plus any pit loss)
    if (isSafetyCar) {
      lapTime = 108.0 + pitTimeLoss + (Math.random() - 0.5) * 0.15;
    }

    car.lastLapTime = Number(lapTime.toFixed(3));
    car.lapTimes.push(car.lastLapTime);
    car.totalTime = Number((car.totalTime + car.lastLapTime).toFixed(3));

    return events;
  }

  /**
   * Advances the simulation by 1 lap given Player and AI decisions.
   */
  function stepLap(state, playerDecision, aiDecision) {
    if (state.isFinished) return state;

    const lapNum = state.currentLap;
    const newEvents = [];
    const prevWeather = state.weather;

    // Update weather for current lap
    state.weather = state.weatherTimeline[lapNum];
    if (state.weather !== prevWeather) {
      newEvents.push({
        type: "weather",
        lap: lapNum,
        text: `WEATHER SHIFT: Track conditions are now ${WEATHER_STATES[state.weather].label}.`
      });
    }

    // Check Safety Car triggers or countdown
    let scTriggeredThisLap = false;
    if (state.safetyCarLapsRemaining > 0) {
      state.safetyCarLapsRemaining -= 1;
      if (state.safetyCarLapsRemaining === 0) {
        newEvents.push({
          type: "sc",
          lap: lapNum,
          text: "SAFETY CAR IN THIS LAP: Green flag racing resumes!"
        });
      }
    } else if (!state.safetyCarUsed && lapNum >= 5 && lapNum <= 16) {
      // Higher chance of incident in wet conditions
      const scChance = state.weather === "HEAVY_RAIN" ? 0.18 : 0.08;
      if (Math.random() < scChance) {
        state.safetyCarUsed = true;
        state.safetyCarLapsRemaining = 2;
        scTriggeredThisLap = true;
        newEvents.push({
          type: "sc",
          lap: lapNum,
          text: "⚠️ SAFETY CAR DEPLOYED! Incident in Sector 2 — Pit-lane delta reduced to 10.5s."
        });
      }
    }

    // Record pre-lap leader to detect overtakes
    const playerWasLeading = state.player.totalTime <= state.ai.totalTime;

    // Simulate both cars
    const playerLapEvents = simulateCarLap(state.player, playerDecision, state);
    const aiLapEvents = simulateCarLap(state.ai, aiDecision, state);

    // Compress gap slightly when Safety Car is active
    if (state.safetyCarLapsRemaining > 0) {
      const gap = state.player.totalTime - state.ai.totalTime;
      if (Math.abs(gap) > 1.8) {
        const sign = gap > 0 ? 1 : -1;
        state.player.totalTime = Number((state.ai.totalTime + sign * 1.4).toFixed(3));
      }
    }

    const playerNowLeading = state.player.totalTime <= state.ai.totalTime;
    if (!playerWasLeading && playerNowLeading) {
      newEvents.push({
        type: "overtake",
        lap: lapNum,
        text: `LEAD CHANGE: ${state.player.name} takes P1 from Apex AI Racing!`
      });
    } else if (playerWasLeading && !playerNowLeading) {
      newEvents.push({
        type: "overtake",
        lap: lapNum,
        text: `POSITION LOST: Apex AI Racing moves ahead into P1.`
      });
    }

    // Merge pit events with lap tags
    [...playerLapEvents, ...aiLapEvents].forEach((ev) => {
      newEvents.push({ type: ev.type, lap: lapNum, text: ev.text });
    });

    if (lapNum === TOTAL_LAPS - 1) {
      newEvents.push({
        type: "info",
        lap: lapNum,
        text: "FINAL LAP APPROACHING: One lap remaining after this pass."
      });
    }

    // Check race completion
    if (lapNum >= TOTAL_LAPS) {
      state.isFinished = true;
      newEvents.push({
        type: "finish",
        lap: lapNum,
        text: "🏁 CHEQUERED FLAG! Race complete after 20 laps."
      });
    } else {
      state.currentLap += 1;
      state.forecastText = getForecastHint(state.currentLap, state.weatherTimeline);
    }

    state.eventsLog.push(...newEvents);

    return {
      state,
      newEvents,
      scTriggeredThisLap
    };
  }

  return {
    TOTAL_LAPS,
    COMPOUNDS,
    WEATHER_STATES,
    NORMAL_PIT_LOSS,
    SC_PIT_LOSS,
    formatLapTime,
    createInitialState,
    stepLap
  };
})();