/**
 * strategist.js
 * Rule-based AI rival race strategist + contextual Player Race Engineer radio generator.
 * Evaluates tyre wear, remaining laps, weather radar, undercut windows, and Safety Car opportunities.
 */

const RaceStrategist = (() => {
  /**
   * Determines the optimal tyre compound for a given weather condition and remaining distance.
   */
  function selectBestCompoundForConditions(weather, forecastText, remainingLaps, difficulty) {
    // React proactively to imminent rain on Expert/Race-ready
    if (difficulty !== "Rookie" && forecastText === "RAIN IN 1 LAP" && weather === "DRY") {
      return "INTERMEDIATE";
    }
    if (difficulty === "Expert" && forecastText === "TRACK DRYING SOON" && weather !== "DRY") {
      return remainingLaps <= 9 ? "SOFT" : "MEDIUM";
    }

    if (weather === "HEAVY_RAIN") return "WET";
    if (weather === "LIGHT_RAIN" || weather === "DAMP") return "INTERMEDIATE";

    // Dry weather compound choice based on remaining race distance
    if (remainingLaps <= 8) return "SOFT";
    if (remainingLaps <= 14) return "MEDIUM";
    return "HARD";
  }

  /**
   * Independent AI decision engine.
   * Returns { pit: boolean, compound: string, reason: string }
   */
  function decideAIStrategy(state) {
    const ai = state.ai;
    const player = state.player;
    const lap = state.currentLap;
    const remainingLaps = state.totalLaps - lap + 1;
    const difficulty = state.config.difficulty;
    const weather = state.weather;
    const isSC = state.safetyCarLapsRemaining > 0;

    // Never pit on the final lap unless tyres are completely wrong for heavy rain
    if (remainingLaps <= 1 && weather !== "HEAVY_RAIN") {
      return { pit: false, compound: ai.compound, reason: "Final lap track position" };
    }

    const isSlick = ["SOFT", "MEDIUM", "HARD"].includes(ai.compound);
    const isWetTyre = ["INTERMEDIATE", "WET"].includes(ai.compound);

    // 1. CRITICAL WEATHER MISMATCH EVALUATION
    if ((weather === "LIGHT_RAIN" || weather === "HEAVY_RAIN") && isSlick) {
      // Rookie delays pitting by 1 lap occasionally
      if (difficulty === "Rookie" && weather === "LIGHT_RAIN" && Math.random() < 0.45) {
        return { pit: false, compound: ai.compound, reason: "Rookie hesitating in light rain" };
      }
      const target = weather === "HEAVY_RAIN" ? "WET" : "INTERMEDIATE";
      return { pit: true, compound: target, reason: `Weather switch to ${target}` };
    }

    // Track has dried out while AI is still on wet rubber
    if (weather === "DRY" && isWetTyre && remainingLaps >= 2) {
      if (difficulty === "Rookie" && Math.random() < 0.35) {
        return { pit: false, compound: ai.compound, reason: "Rookie staying out on worn inters" };
      }
      const slickChoice = selectBestCompoundForConditions("DRY", state.forecastText, remainingLaps, difficulty);
      return { pit: true, compound: slickChoice, reason: `Track dry — switching to ${slickChoice}` };
    }

    // Upgrade between Intermediate and Full Wet in Heavy Rain
    if (weather === "HEAVY_RAIN" && ai.compound === "INTERMEDIATE" && remainingLaps >= 3) {
      if (difficulty === "Expert" || (difficulty === "Race-ready" && Math.random() < 0.6)) {
        return { pit: true, compound: "WET", reason: "Heavy rain — upgrading to full Wets" };
      }
    }

    // 2. SAFETY CAR OPPORTUNISTIC PIT WINDOW
    if (isSC && remainingLaps >= 3) {
      const wearThreshold = difficulty === "Expert" ? 68 : 56;
      if (ai.tyreHealth < wearThreshold) {
        const nextComp = selectBestCompoundForConditions(weather, state.forecastText, remainingLaps, difficulty);
        return { pit: true, compound: nextComp, reason: "Opportunistic Safety Car pit stop" };
      }
    }

    // 3. EXPERT PROACTIVE WEATHER GAMBLE (1 lap before rain)
    if (difficulty === "Expert" && state.forecastText === "RAIN IN 1 LAP" && isSlick && remainingLaps >= 4) {
      return { pit: true, compound: "INTERMEDIATE", reason: "Proactive undercut onto Intermediates before rain" };
    }

    // 4. STANDARD TYRE DEGRADATION & UNDERCUT LOGIC
    const criticalWear = difficulty === "Expert" ? 44 : difficulty === "Race-ready" ? 38 : 30;
    const gapToPlayer = player.totalTime - ai.totalTime; // Positive means AI is ahead

    // Undercut check: if AI is behind within 3.5s and tyres are below 58%
    const canUndercut =
      difficulty !== "Rookie" &&
      gapToPlayer < 0 &&
      gapToPlayer > -3.5 &&
      ai.tyreHealth < 58 &&
      ai.pitStops === player.pitStops &&
      remainingLaps >= 5;

    if ((ai.tyreHealth <= criticalWear || canUndercut) && remainingLaps >= 3) {
      const nextComp = selectBestCompoundForConditions(weather, state.forecastText, remainingLaps, difficulty);
      return {
        pit: true,
        compound: nextComp,
        reason: canUndercut ? `Undercut attempt on ${nextComp}` : `Tyre wear pit stop (${ai.tyreHealth.toFixed(0)}%)`
      };
    }

    return { pit: false, compound: ai.compound, reason: "Extending current stint" };
  }

  /**
   * Generates contextual Pit Wall Team Radio messages for the player.
   */
  function generateTeamRadio(state, lastTurnInfo) {
    const p = state.player;
    const weather = state.weather;
    const isSlick = ["SOFT", "MEDIUM", "HARD"].includes(p.compound);
    const isWetTyre = ["INTERMEDIATE", "WET"].includes(p.compound);
    const remainingLaps = state.totalLaps - state.currentLap + 1;

    if (state.isFinished) {
      const won = p.totalTime <= state.ai.totalTime;
      return won
        ? "P1! Chequered flag! Textbook execution from the pit wall today!"
        : "Chequered flag. Solid effort out there — let's review the telemetry in debrief.";
    }

    // Urgent weather mismatch alerts
    if ((weather === "LIGHT_RAIN" || weather === "HEAVY_RAIN") && isSlick) {
      const target = weather === "HEAVY_RAIN" ? "full WET" : "INTERMEDIATE";
      return `Track is wet and we have zero grip on slicks! Box this lap for ${target} tyres.`;
    }

    if (weather === "DRY" && isWetTyre && remainingLaps >= 2) {
      return "Dry line is fully formed — wet tyres are overheating. Box for slicks!";
    }

    // Safety Car alert
    if (lastTurnInfo && lastTurnInfo.scTriggeredThisLap) {
      return "Safety Car deployed! Pit loss is down to 10.5s — check tyre life if you want a cheap stop.";
    }

    // Radar warning
    if (state.forecastText === "RAIN IN 1 LAP" && isSlick) {
      return "Radar shows rain arriving next lap. Prepare to switch to Intermediates.";
    }

    // Tyre degradation warning
    if (p.tyreHealth < 36 && remainingLaps >= 3) {
      return `Tyres are falling off the cliff (${p.tyreHealth.toFixed(0)}% left). Consider boxing soon.`;
    }

    // Positive reinforcement after a smart pit stop
    if (lastTurnInfo && lastTurnInfo.playerPitted) {
      return "Clean stop by the crew! Push now on fresh rubber — clear air ahead.";
    }

    // Track position battle advice
    const gap = Math.abs(p.totalTime - state.ai.totalTime);
    if (p.totalTime <= state.ai.totalTime && gap < 2.0) {
      return `We hold P1 by ${gap.toFixed(2)}s. Manage your pace and defend track position.`;
    }

    if (remainingLaps <= 3) {
      return `Final ${remainingLaps} laps! Give it everything to the flag.`;
    }

    return `Tyres at ${p.tyreHealth.toFixed(0)}%. Pace looks steady — keep monitoring the gap.`;
  }

  return {
    decideAIStrategy,
    generateTeamRadio
  };
})();