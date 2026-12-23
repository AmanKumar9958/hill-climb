export function createSoundEngine() {
  let ctx = null;
  let engineOsc = null;
  let engineGain = null;
  let muted = false;
  let started = false;

  function init() {
    if (started) {
      if (ctx && ctx.state === "suspended") ctx.resume();
      return;
    }

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    ctx = new AudioCtx();

    // Continuous engine hum (low sawtooth wave softened through a filter)
    engineOsc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    engineGain = ctx.createGain();

    engineOsc.type = "sawtooth";
    engineOsc.frequency.value = 55;

    filter.type = "lowpass";
    filter.frequency.value = 260;

    engineGain.gain.value = 0.0;

    engineOsc.connect(filter);
    filter.connect(engineGain);
    engineGain.connect(ctx.destination);
    engineOsc.start();

    started = true;
  }

  function updateEngine(speedKmh, isGas, isSilent) {
    if (!started || !ctx || ctx.state !== "running") return;

    const now = ctx.currentTime;
    if (muted || isSilent) {
      engineGain.gain.setTargetAtTime(0, now, 0.06);
      return;
    }

    // Engine pitch rises with speed + gets an instant rev boost when pressing Gas
    const targetFreq = 52 + Math.min(speedKmh, 110) * 1.45 + (isGas ? 24 : 0);
    const targetVol = isGas ? 0.09 : 0.04;

    engineOsc.frequency.setTargetAtTime(targetFreq, now, 0.05);
    engineGain.gain.setTargetAtTime(targetVol, now, 0.06);
  }

  function playTone(freqStart, freqEnd, duration, type = "sine", volume = 0.14) {
    if (muted || !started || !ctx || ctx.state !== "running") return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);

    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  function playEvent(type) {
    if (muted || !started || !ctx || ctx.state !== "running") return;

    if (type === "coin") {
      playTone(880, 1320, 0.11, "sine", 0.12);
    } else if (type === "fuel") {
      playTone(320, 680, 0.22, "triangle", 0.16);
      setTimeout(() => playTone(520, 920, 0.2, "triangle", 0.14), 100);
    } else if (type === "checkpoint") {
      playTone(523, 523, 0.12, "triangle", 0.15);
      setTimeout(() => playTone(659, 659, 0.12, "triangle", 0.15), 90);
      setTimeout(() => playTone(784, 1046, 0.28, "triangle", 0.16), 180);
    } else if (type === "flip") {
      playTone(440, 1100, 0.25, "sine", 0.15);
    } else if (type === "crash") {
      playTone(160, 35, 0.45, "sawtooth", 0.22);
    }
  }

  function setMuted(nextMuted) {
    muted = nextMuted;
    if (muted && engineGain && ctx) {
      engineGain.gain.setTargetAtTime(0, ctx.currentTime, 0.03);
    }
  }

  function destroy() {
    if (ctx) {
      ctx.close().catch(() => {});
      ctx = null;
      started = false;
    }
  }

  return {
    unlock: init,
    updateEngine,
    playEvent,
    setMuted,
    destroy,
  };
}