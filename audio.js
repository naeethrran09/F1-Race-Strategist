/**
 * audio.js
 * Pure Web Audio API synthesizer for motorsport pit-wall sound effects.
 * Zero external audio files required. Respects browser autoplay policies by
 * initializing only upon explicit user toggle interaction.
 */

const PitAudio = (() => {
  let ctx = null;
  let isEnabled = false;
  let engineOsc = null;
  let engineGain = null;

  function ensureContext() {
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        ctx = new AudioCtx();
      }
    }
    if (ctx && ctx.state === "suspended") {
      ctx.resume();
    }
  }

  /**
   * Toggles audio on/off and starts/stops subtle pit-wall engine hum.
   */
  function toggle() {
    isEnabled = !isEnabled;
    if (isEnabled) {
      ensureContext();
      startEngineAmbience();
      playConfirmBeep();
    } else {
      stopEngineAmbience();
    }
    return isEnabled;
  }

  function startEngineAmbience() {
    if (!isEnabled || !ctx || engineOsc) return;
    try {
      engineOsc = ctx.createOscillator();
      engineGain = ctx.createGain();
      engineOsc.type = "sawtooth";
      engineOsc.frequency.setValueAtTime(58, ctx.currentTime);

      // Low-pass filter to make it a soft background rumble
      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(140, ctx.currentTime);

      engineGain.gain.setValueAtTime(0.025, ctx.currentTime);
      engineOsc.connect(filter);
      filter.connect(engineGain);
      engineGain.connect(ctx.destination);
      engineOsc.start();
    } catch (_) {
      // Ignore if browser blocks audio context unexpectedly
    }
  }

  function stopEngineAmbience() {
    if (engineOsc) {
      try {
        engineOsc.stop();
        engineOsc.disconnect();
      } catch (_) {}
      engineOsc = null;
      engineGain = null;
    }
  }

  function playTone(freq, duration, type = "sine", volume = 0.12, delay = 0) {
    if (!isEnabled || !ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  /**
   * F1-style starting gantry beep sequence.
   */
  function playRaceStart() {
    if (!isEnabled) return;
    ensureContext();
    playTone(440, 0.16, "square", 0.09, 0.0);
    playTone(440, 0.16, "square", 0.09, 0.22);
    playTone(880, 0.35, "square", 0.12, 0.44);
  }

  /**
   * Crisp telemetry confirmation chime when advancing a lap.
   */
  function playConfirmBeep() {
    if (!isEnabled) return;
    ensureContext();
    playTone(620, 0.1, "triangle", 0.11, 0);
    playTone(840, 0.14, "triangle", 0.11, 0.08);
  }

  /**
   * Double pit-lane radio alert.
   */
  function playPitAlert() {
    if (!isEnabled) return;
    ensureContext();
    playTone(960, 0.12, "sawtooth", 0.11, 0);
    playTone(720, 0.18, "sawtooth", 0.11, 0.14);
  }

  /**
   * Weather / Safety Car caution alert.
   */
  function playHazardAlert() {
    if (!isEnabled) return;
    ensureContext();
    playTone(520, 0.18, "square", 0.1, 0);
    playTone(390, 0.24, "square", 0.1, 0.2);
  }

  /**
   * Chequered flag celebratory triad.
   */
  function playChequeredFlag() {
    if (!isEnabled) return;
    ensureContext();
    playTone(523.25, 0.18, "triangle", 0.14, 0.0);
    playTone(659.25, 0.18, "triangle", 0.14, 0.16);
    playTone(783.99, 0.18, "triangle", 0.14, 0.32);
    playTone(1046.5, 0.45, "triangle", 0.16, 0.48);
  }

  return {
    toggle,
    isEnabled: () => isEnabled,
    playRaceStart,
    playConfirmBeep,
    playPitAlert,
    playHazardAlert,
    playChequeredFlag
  };
})();