/**
 * app.js
 * UI controller connecting RaceSimulator, RaceStrategist, and PitAudio
 * to the DOM. Handles screen navigation, circuit animations, live strategy
 * previews, input locking, and post-race debrief generation.
 */

document.addEventListener("DOMContentLoaded", () => {
  // Application State
  let raceState = null;
  let lastConfig = null;
  let selectedNextCompound = "MEDIUM";
  let isProcessingLap = false;

  // DOM References — Screens & Header
  const screens = {
    setup: document.getElementById("setup-screen"),
    race: document.getElementById("race-screen"),
    results: document.getElementById("results-screen")
  };
  const statusPill = document.getElementById("race-status-pill");
  const audioToggleBtn = document.getElementById("audio-toggle-btn");
  const audioIcon = document.getElementById("audio-icon");
  const audioLabel = document.getElementById("audio-label");

  // DOM References — Setup Form
  const setupForm = document.getElementById("race-setup-form");
  const teamSelect = document.getElementById("team-select");
  const difficultySelect = document.getElementById("difficulty-select");
  const weatherSelect = document.getElementById("weather-select");

  // DOM References — HUD & Circuit
  const hudLap = document.getElementById("hud-lap");
  const hudPosition = document.getElementById("hud-position");
  const hudGap = document.getElementById("hud-gap");
  const hudWeather = document.getElementById("hud-weather");
  const hudFlag = document.getElementById("hud-flag");
  const trackConditionTag = document.getElementById("track-condition-tag");
  const radarForecast = document.getElementById("radar-forecast");
  const trackPath = document.getElementById("track-path");
  const playerMarker = document.getElementById("player-marker");
  const aiMarker = document.getElementById("ai-marker");

  // DOM References — Car Telemetry Cards
  const legendPlayerTeam = document.getElementById("legend-player-team");
  const legendAiDiff = document.getElementById("legend-ai-diff");
  const playerTeamLabel = document.getElementById("player-team-label");
  const playerPits = document.getElementById("player-pits");
  const playerTyreBadge = document.getElementById("player-tyre-badge");
  const playerTyreName = document.getElementById("player-tyre-name");
  const playerTyreAge = document.getElementById("player-tyre-age");
  const playerHealthBar = document.getElementById("player-health-bar");
  const playerTyreHealth = document.getElementById("player-tyre-health");
  const playerLastLap = document.getElementById("player-last-lap");

  const aiPits = document.getElementById("ai-pits");
  const aiTyreBadge = document.getElementById("ai-tyre-badge");
  const aiTyreName = document.getElementById("ai-tyre-name");
  const aiTyreAge = document.getElementById("ai-tyre-age");
  const aiHealthBar = document.getElementById("ai-health-bar");
  const aiTyreHealth = document.getElementById("ai-tyre-health");
  const aiLastLap = document.getElementById("ai-last-lap");

  // DOM References — Strategy Console & Radio
  const consoleLapNum = document.getElementById("console-lap-num");
  const pitCheckbox = document.getElementById("pit-this-lap");
  const pitToggleContainer = document.getElementById("pit-toggle-container");
  const pitCostHint = document.getElementById("pit-cost-hint");
  const tyreButtons = document.querySelectorAll(".tyre-btn");
  const strategyPreviewText = document.getElementById("strategy-preview-text");
  const confirmLapBtn = document.getElementById("confirm-lap-btn");
  const radioText = document.getElementById("radio-text");
  const raceLogFeed = document.getElementById("race-log-feed");
  const abortRaceBtn = document.getElementById("abort-race-btn");

  // DOM References — Results Screen
  const resultsHeadline = document.getElementById("results-headline");
  const resultsSubheadline = document.getElementById("results-subheadline");
  const classificationBody = document.getElementById("classification-body");
  const debriefContent = document.getElementById("debrief-content");
  const raceAgainBtn = document.getElementById("race-again-btn");
  const newRaceBtn = document.getElementById("new-race-btn");

  /* ========================================================================
     NAVIGATION & AUDIO TOGGLE
     ======================================================================== */
  function showScreen(name) {
    Object.values(screens).forEach((el) => el.classList.remove("active"));
    screens[name].classList.add("active");
  }

  audioToggleBtn.addEventListener("click", () => {
    const active = PitAudio.toggle();
    audioToggleBtn.setAttribute("aria-pressed", String(active));
    audioIcon.textContent = active ? "🔊" : "🔇";
    audioLabel.textContent = active ? "AUDIO ON" : "AUDIO OFF";
  });

  /* ========================================================================
     RACE INITIALIZATION
     ======================================================================== */
  function startNewRace(config) {
    lastConfig = { ...config };
    raceState = RaceSimulator.createInitialState(config);
    isProcessingLap = false;

    // Reset Strategy Console defaults
    selectedNextCompound = raceState.player.compound;
    pitCheckbox.checked = false;
    updatePitBoxStyling();
    highlightSelectedTyreButton(selectedNextCompound);

    // Clear and seed Race Log
    raceLogFeed.innerHTML = "";
    appendLogEntry(
      0,
      `LIGHTS OUT! ${config.team} starts P2 on ${raceState.player.compound}. Apex AI starts P1 on ${raceState.ai.compound}.`,
      "info"
    );

    // Set Team labels
    legendPlayerTeam.textContent = config.team;
    playerTeamLabel.textContent = config.team;
    legendAiDiff.textContent = config.difficulty;

    // Initial Radio Message
    radioText.textContent = `"${RaceStrategist.generateTeamRadio(raceState, null)}"`;

    updateDashboardUI();
    showScreen("race");
    PitAudio.playRaceStart();
  }

  setupForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const chosenTyreInput = document.querySelector('input[name="startingTyre"]:checked');
    const config = {
      team: teamSelect.value || "Scuderia Rosso",
      startingTyre: chosenTyreInput ? chosenTyreInput.value : "MEDIUM",
      difficulty: difficultySelect.value || "Race-ready",
      weatherMode: weatherSelect.value || "Changeable"
    };
    startNewRace(config);
  });

  /* ========================================================================
     STRATEGY CONSOLE INTERACTIONS
     ======================================================================== */
  function highlightSelectedTyreButton(compound) {
    tyreButtons.forEach((btn) => {
      btn.classList.toggle("selected", btn.dataset.compound === compound);
    });
    updateStrategyPreview();
  }

  function updatePitBoxStyling() {
    pitToggleContainer.classList.toggle("pit-active", pitCheckbox.checked);
    updateStrategyPreview();
  }

  function updateStrategyPreview() {
    if (!raceState) return;
    const isSC = raceState.safetyCarLapsRemaining > 0;
    const estLoss = isSC ? RaceSimulator.SC_PIT_LOSS : RaceSimulator.NORMAL_PIT_LOSS;
    pitCostHint.textContent = `Est. Pit Loss: ${estLoss.toFixed(1)}s${isSC ? " (Safety Car Discount!)" : ""} • Fits selected compound & resets wear`;

    if (pitCheckbox.checked) {
      strategyPreviewText.innerHTML = `<strong>BOX THIS LAP:</strong> Lose ~${estLoss.toFixed(1)}s in pit lane, fit fresh <strong>${selectedNextCompound}</strong> tyres (100% health).`;
    } else {
      strategyPreviewText.innerHTML = `<strong>STAY OUT:</strong> Continue on current <strong>${raceState.player.compound}</strong> tyres (${raceState.player.tyreHealth.toFixed(0)}% health). No pit time loss.`;
    }
  }

  pitCheckbox.addEventListener("change", updatePitBoxStyling);

  tyreButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      selectedNextCompound = btn.dataset.compound;
      // Automatically tick "Pit This Lap" if visitor selects a different compound
      if (raceState && selectedNextCompound !== raceState.player.compound && !pitCheckbox.checked) {
        pitCheckbox.checked = true;
        updatePitBoxStyling();
      }
      highlightSelectedTyreButton(selectedNextCompound);
    });
  });

  /* ========================================================================
     LAP EXECUTION LOOP
     ======================================================================== */
  confirmLapBtn.addEventListener("click", () => {
    if (!raceState || raceState.isFinished || isProcessingLap) return;

    isProcessingLap = true;
    confirmLapBtn.disabled = true;

    const playerDecision = {
      pit: pitCheckbox.checked,
      compound: selectedNextCompound
    };

    // AI evaluates race state independently before lap is simulated
    const aiDecision = RaceStrategist.decideAIStrategy(raceState);

    // Step simulation by 1 lap
    const result = RaceSimulator.stepLap(raceState, playerDecision, aiDecision);

    // Audio cues based on events
    if (raceState.isFinished) {
      PitAudio.playChequeredFlag();
    } else if (playerDecision.pit) {
      PitAudio.playPitAlert();
    } else if (result.scTriggeredThisLap || result.newEvents.some((e) => e.type === "weather")) {
      PitAudio.playHazardAlert();
    } else {
      PitAudio.playConfirmBeep();
    }

    // Append events to Race Log
    result.newEvents.forEach((ev) => {
      appendLogEntry(ev.lap, ev.text, ev.type);
    });

    // Update Team Radio
    const radioMsg = RaceStrategist.generateTeamRadio(raceState, {
      playerPitted: playerDecision.pit,
      scTriggeredThisLap: result.scTriggeredThisLap
    });
    radioText.textContent = `"${radioMsg}"`;

    // Reset pit checkbox after executing a pit stop
    if (playerDecision.pit) {
      pitCheckbox.checked = false;
      updatePitBoxStyling();
    }

    updateDashboardUI();

    if (raceState.isFinished) {
      setTimeout(() => {
        renderFinalResults();
        showScreen("results");
        isProcessingLap = false;
        confirmLapBtn.disabled = false;
      }, 950);
    } else {
      setTimeout(() => {
        isProcessingLap = false;
        confirmLapBtn.disabled = false;
      }, 280);
    }
  });

  /* ========================================================================
     UI RENDERING & CIRCUIT MARKERS
     ======================================================================== */
  function getCompoundCssClass(compound) {
    const map = {
      SOFT: "tyre-soft",
      MEDIUM: "tyre-medium",
      HARD: "tyre-hard",
      INTERMEDIATE: "tyre-inter",
      WET: "tyre-wet"
    };
    return map[compound] || "tyre-medium";
  }

  function updateTyreCard(car, prefix) {
    const compObj = RaceSimulator.COMPOUNDS[car.compound];
    const badgeEl = prefix === "player" ? playerTyreBadge : aiTyreBadge;
    const nameEl = prefix === "player" ? playerTyreName : aiTyreName;
    const ageEl = prefix === "player" ? playerTyreAge : aiTyreAge;
    const barEl = prefix === "player" ? playerHealthBar : aiHealthBar;
    const pctEl = prefix === "player" ? playerTyreHealth : aiTyreHealth;
    const lapEl = prefix === "player" ? playerLastLap : aiLastLap;
    const pitsEl = prefix === "player" ? playerPits : aiPits;

    badgeEl.className = `tyre-dot ${getCompoundCssClass(car.compound)}`;
    badgeEl.textContent = compObj.code;
    nameEl.textContent = compObj.name;
    ageEl.textContent = car.tyreAge;
    pitsEl.textContent = car.pitStops;

    const health = Math.max(0, Math.round(car.tyreHealth));
    pctEl.textContent = `${health}%`;
    barEl.style.width = `${health}%`;
    barEl.style.backgroundColor =
      health > 55 ? "var(--status-green)" : health > 32 ? "var(--status-yellow)" : "var(--accent-red)";

    lapEl.textContent = RaceSimulator.formatLapTime(car.lastLapTime);
  }

  function updateCircuitPositions() {
    if (!trackPath || typeof trackPath.getTotalLength !== "function") return;
    const totalLen = trackPath.getTotalLength();

    // Calculate relative visual progress along the circuit SVG
    const completedLaps = raceState.isFinished ? raceState.totalLaps : raceState.currentLap - 1;
    const gapSeconds = raceState.player.totalTime - raceState.ai.totalTime; // positive = AI ahead
    const gapFraction = Math.max(-0.35, Math.min(0.35, gapSeconds / 82.0));

    const aiProgress = ((completedLaps * 0.23) % 1 + 1) % 1;
    const playerProgress = (((completedLaps * 0.23) - gapFraction) % 1 + 1) % 1;

    const aiPt = trackPath.getPointAtLength(aiProgress * totalLen);
    const playerPt = trackPath.getPointAtLength(playerProgress * totalLen);

    aiMarker.setAttribute("transform", `translate(${aiPt.x.toFixed(1)}, ${aiPt.y.toFixed(1)})`);
    playerMarker.setAttribute("transform", `translate(${playerPt.x.toFixed(1)}, ${playerPt.y.toFixed(1)})`);
  }

  function updateDashboardUI() {
    const p = raceState.player;
    const ai = raceState.ai;
    const weatherObj = RaceSimulator.WEATHER_STATES[raceState.weather];
    const isSC = raceState.safetyCarLapsRemaining > 0;

    hudLap.textContent = raceState.currentLap;
    consoleLapNum.textContent = raceState.currentLap;

    const playerLeading = p.totalTime <= ai.totalTime;
    hudPosition.textContent = playerLeading ? "P1" : "P2";
    hudPosition.style.color = playerLeading ? "var(--status-green)" : "var(--text-main)";

    const absGap = Math.abs(p.totalTime - ai.totalTime).toFixed(3);
    hudGap.textContent = playerLeading ? `-${absGap}s (LEAD)` : `+${absGap}s`;

    hudWeather.textContent = weatherObj.label;
    trackConditionTag.textContent = weatherObj.grip;
    radarForecast.textContent = `RADAR: ${raceState.forecastText}`;

    if (raceState.isFinished) {
      hudFlag.textContent = "CHEQUERED";
      hudFlag.className = "metric-value";
      statusPill.textContent = "RACE FINISHED";
      statusPill.className = "status-pill status-finish";
    } else if (isSC) {
      hudFlag.textContent = `SAFETY CAR (${raceState.safetyCarLapsRemaining}L)`;
      hudFlag.className = "metric-value status-yellow";
      statusPill.textContent = "SAFETY CAR DEPLOYED";
      statusPill.className = "status-pill status-sc";
    } else {
      hudFlag.textContent = "GREEN FLAG";
      hudFlag.className = "metric-value status-green";
      statusPill.textContent = `LIVE • LAP ${raceState.currentLap}/20`;
      statusPill.className = "status-pill status-live";
    }

    updateTyreCard(p, "player");
    updateTyreCard(ai, "ai");
    updateCircuitPositions();
    updateStrategyPreview();
  }

  function appendLogEntry(lap, text, type = "info") {
    const item = document.createElement("div");
    item.className = `log-entry log-${type}`;
    const lapTag = lap > 0 ? `LAP ${String(lap).padStart(2, "0")}` : "GRID";
    item.innerHTML = `<span class="log-lap">[${lapTag}]</span>${text}`;
    raceLogFeed.prepend(item);
  }

  /* ========================================================================
     FINAL RESULTS & STRATEGY DEBRIEF
     ======================================================================== */
  function computeAverageLap(lapTimes) {
    if (!lapTimes.length) return "--:--.---";
    const sum = lapTimes.reduce((acc, v) => acc + v, 0);
    return RaceSimulator.formatLapTime(sum / lapTimes.length);
  }

  function renderFinalResults() {
    const p = raceState.player;
    const ai = raceState.ai;
    const playerWon = p.totalTime <= ai.totalTime;
    const finalGap = Math.abs(p.totalTime - ai.totalTime).toFixed(3);

    resultsHeadline.textContent = playerWon
      ? `VICTORY! ${p.name.toUpperCase()} WINS P1`
      : `P2 FINISH — APEX AI TAKES VICTORY`;

    resultsSubheadline.textContent = playerWon
      ? `${p.name} beat Apex AI Racing by ${finalGap} seconds across 20 laps.`
      : `Apex AI Racing finished ${finalGap} seconds ahead of ${p.name}.`;

    const standings = playerWon
      ? [
          { pos: "P1", car: p, gap: "WINNER", isWinner: true },
          { pos: "P2", car: ai, gap: `+${finalGap}s`, isWinner: false }
        ]
      : [
          { pos: "P1", car: ai, gap: "WINNER", isWinner: true },
          { pos: "P2", car: p, gap: `+${finalGap}s`, isWinner: false }
        ];

    classificationBody.innerHTML = standings
      .map(
        (row) => `
        <tr class="${row.isWinner ? "winner-row" : ""}">
          <td><strong>${row.pos}</strong></td>
          <td>${row.car.name}</td>
          <td>${row.car.pitStops}</td>
          <td>${computeAverageLap(row.car.lapTimes)}</td>
          <td>${row.car.compound} (${Math.round(row.car.tyreHealth)}%)</td>
          <td><strong>${row.gap}</strong></td>
        </tr>`
      )
      .join("");

    // Generate analytical Strategy Debrief
    const debriefPoints = [];

    // 1. Winning factor
    if (playerWon) {
      debriefPoints.push({
        title: "Why Your Strategy Won",
        body: `Starting from P2, ${p.name} overturned the initial 1.5s grid deficit through superior tyre management and pit timing, finishing ${finalGap}s clear.`
      });
    } else {
      debriefPoints.push({
        title: "Why Apex AI Won",
        body: `Apex AI Racing (${raceState.config.difficulty} difficulty) maintained higher net pace over 20 laps, winning by ${finalGap}s with ${ai.pitStops} pit stop(s).`
      });
    }

    // 2. Pit stop & tyre wear analysis
    if (p.pitStops === 0) {
      debriefPoints.push({
        title: "Zero-Stop Gamble & Degradation",
        body: `You completed the race without pitting, ending at ${Math.round(p.tyreHealth)}% tyre health. While you saved ~18.5s in the pit lane, late-stint tyre wear slowed your lap times.`
      });
    } else {
      const pitLaps = p.pitHistory.map((h) => `Lap ${h.lap} (${h.compound}${h.underSC ? " under SC" : ""})`).join(", ");
      debriefPoints.push({
        title: "Pit Window Execution",
        body: `You boxed ${p.pitStops} time(s): ${pitLaps}. You finished on ${p.compound} rubber at ${Math.round(p.tyreHealth)}% health.`
      });
    }

    // 3. Weather impact
    if (raceState.config.weatherMode === "Dry") {
      debriefPoints.push({
        title: "Weather & Compound Pace",
        body: "Dry conditions throughout allowed pure slick-tyre pace optimization between Soft, Medium, and Hard compounds."
      });
    } else {
      debriefPoints.push({
        title: "Weather Adaptation",
        body: `In ${raceState.config.weatherMode} conditions, matching Intermediate or Wet tyres to rainfall intensity was critical—running slicks in rain costs 7.5s to 14.5s per lap.`
      });
    }

    // 4. Actionable tip for next race
    let tip = "Try challenging Expert AI difficulty in Changeable weather for the ultimate pit-wall test.";
    if (!playerWon && p.tyreHealth < 25) {
      tip = "Your tyres dropped past the performance cliff late in the stint. Boxing 2–3 laps earlier will yield faster overall race time.";
    } else if (!playerWon && p.pitStops > ai.pitStops) {
      tip = "Extra pit stops cost ~18.5s each. Try stretching a Medium or Hard stint unless a Safety Car gives you a discounted stop.";
    }
    debriefPoints.push({
      title: "Next Race Recommendation",
      body: tip
    });

    debriefContent.innerHTML = debriefPoints
      .map(
        (pt) => `
        <div class="debrief-item">
          <strong>${pt.title}</strong>
          <span>${pt.body}</span>
        </div>`
      )
      .join("");
  }

  /* ========================================================================
     RESTART & ABORT CONTROLS
     ======================================================================== */
  raceAgainBtn.addEventListener("click", () => {
    if (lastConfig) {
      startNewRace(lastConfig);
    }
  });

  newRaceBtn.addEventListener("click", () => {
    statusPill.textContent = "PRE-RACE SETUP";
    statusPill.className = "status-pill status-standby";
    showScreen("setup");
  });

  abortRaceBtn.addEventListener("click", () => {
    statusPill.textContent = "PRE-RACE SETUP";
    statusPill.className = "status-pill status-standby";
    showScreen("setup");
  });
});