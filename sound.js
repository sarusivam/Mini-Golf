"use strict";

const gameSound = (() => {
  const storageKey = "meadow-putt-muted";
  const volume = .65;
  let muted = false;
  let audio;
  let output;
  let noise;
  let lastBounce = -Infinity;

  try {
    muted = localStorage.getItem(storageKey) === "true";
  } catch {
    // Sound still works when browser storage is unavailable.
  }

  function start() {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return false;
    try {
      audio = new Audio();
      output = audio.createGain();
      output.gain.value = volume;
      output.connect(audio.destination);
      noise = audio.createBuffer(1, Math.ceil(audio.sampleRate * .06), audio.sampleRate);
      const samples = noise.getChannelData(0);
      for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
      return true;
    } catch {
      audio = undefined;
      return false;
    }
  }

  function voice(source, time, duration, volume, destination = output) {
    const gain = audio.createGain();
    gain.gain.setValueAtTime(.0001, time);
    gain.gain.exponentialRampToValueAtTime(volume, time + .003);
    gain.gain.exponentialRampToValueAtTime(.0001, time + duration);
    source.connect(gain);
    gain.connect(destination);
    source.addEventListener("ended", () => {
      source.disconnect();
      gain.disconnect();
    }, { once: true });
    source.start(time);
    source.stop(time + duration);
  }

  function tone(time, duration, pitch, endPitch, volume, type = "sine") {
    const oscillator = audio.createOscillator();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(pitch, time);
    oscillator.frequency.exponentialRampToValueAtTime(endPitch, time + duration);
    voice(oscillator, time, duration, volume);
  }

  function tap(time, duration, pitch, volume) {
    const source = audio.createBufferSource();
    source.buffer = noise;
    const filter = audio.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = pitch;
    filter.connect(output);
    source.onended = () => filter.disconnect();
    voice(source, time, duration, volume, filter);
  }

  function synthesize(kind, strength) {
    if (muted || audio.state !== "running") return;
    const time = audio.currentTime;
    const weight = .38 + .62 * strength;
    switch (kind) {
      case "putt":
        tap(time, .026, 2800, .23 * weight);
        tone(time, .058, 690, 380, .18 * weight, "triangle");
        break;
      case "wall":
        if (time - lastBounce < .045) return;
        lastBounce = time;
        tap(time, .021, 1150, .14 * weight);
        tone(time, .065, 255 + 90 * strength, 125, .2 * weight, "triangle");
        break;
      case "cup":
        tone(time, .094, 350, 104, .26, "triangle");
        tap(time + .03, .045, 850, .15);
        tone(time + .083, .17, 659, 659, .13);
        tone(time + .14, .19, 988, 988, .12);
        break;
      case "boost":
        tone(time, .19, 190, 1050, .23, "triangle");
        tone(time + .026, .16, 315, 1680, .12);
        break;
    }
  }

  function play(kind, strength = 1) {
    if (muted) return;
    if (!audio && (kind !== "putt" || !start())) return;
    if (audio.state === "running") synthesize(kind, strength);
    else if (kind === "putt") {
      // Putt begins in a pointerup or keydown gesture, which can unlock audio.
      audio.resume().then(() => synthesize(kind, strength)).catch(() => {});
    }
  }

  function toggle() {
    muted = !muted;
    if (!muted && (audio || start()) && audio.state !== "running") {
      audio.resume().catch(() => {});
    }
    if (output) {
      const time = audio.currentTime;
      output.gain.cancelScheduledValues(time);
      output.gain.setTargetAtTime(muted ? 0 : volume, time, .006);
    }
    try {
      localStorage.setItem(storageKey, String(muted));
    } catch {
      // Retain the setting for this run.
    }
  }

  return { get muted() { return muted; }, play, toggle };
})();
