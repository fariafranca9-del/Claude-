export function createAudio() {
  const AudioContextClass =
    globalThis.AudioContext || globalThis.webkitAudioContext;

  let context = null;
  let graph = null;
  let startPromise = null;
  let disposed = false;
  let engineSpeed = 0;
  let sirenActive = false;
  let weatherActive = false;

  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

  function setParam(param, value, time = 0.25) {
    if (!context || !param) return;
    const now = context.currentTime;
    param.cancelScheduledValues(now);
    param.setTargetAtTime(value, now, time);
  }

  function createNoiseBuffer(audioContext) {
    const length = audioContext.sampleRate * 2;
    const buffer = audioContext.createBuffer(1, length, audioContext.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) {
      samples[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  function createNoiseSource(audioContext, buffer, destination, track) {
    const source = audioContext.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.connect(destination);
    source.start();
    track(source);
    return source;
  }

  function buildGraph(audioContext) {
    const nodes = [];
    const track = (node) => {
      nodes.push(node);
      return node;
    };
    const output = track(audioContext.createGain());
    output.gain.value = 0.65;
    output.connect(audioContext.destination);

    const noiseBuffer = createNoiseBuffer(audioContext);

    const engineGain = track(audioContext.createGain());
    engineGain.gain.value = 0;
    engineGain.connect(output);

    const engineTone = track(audioContext.createOscillator());
    engineTone.type = "sawtooth";
    engineTone.frequency.value = 42;
    engineTone.connect(engineGain);
    engineTone.start();

    const engineHarmonicGain = track(audioContext.createGain());
    engineHarmonicGain.gain.value = 0.28;
    engineHarmonicGain.connect(engineGain);
    const engineHarmonic = track(audioContext.createOscillator());
    engineHarmonic.type = "triangle";
    engineHarmonic.frequency.value = 86;
    engineHarmonic.connect(engineHarmonicGain);
    engineHarmonic.start();

    const roadFilter = track(audioContext.createBiquadFilter());
    roadFilter.type = "lowpass";
    roadFilter.frequency.value = 240;
    const roadGain = track(audioContext.createGain());
    roadGain.gain.value = 0;
    roadFilter.connect(roadGain);
    roadGain.connect(output);
    createNoiseSource(audioContext, noiseBuffer, roadFilter, track);

    const oceanFilter = track(audioContext.createBiquadFilter());
    oceanFilter.type = "lowpass";
    oceanFilter.frequency.value = 650;
    oceanFilter.Q.value = 0.5;
    const oceanGain = track(audioContext.createGain());
    oceanGain.gain.value = 0.12;
    oceanFilter.connect(oceanGain);
    oceanGain.connect(output);
    createNoiseSource(audioContext, noiseBuffer, oceanFilter, track);

    const surfLfo = track(audioContext.createOscillator());
    surfLfo.type = "sine";
    surfLfo.frequency.value = 0.12;
    const surfDepth = track(audioContext.createGain());
    surfDepth.gain.value = 0.045;
    surfLfo.connect(surfDepth);
    surfDepth.connect(oceanGain.gain);
    surfLfo.start();

    const airFilter = track(audioContext.createBiquadFilter());
    airFilter.type = "highpass";
    airFilter.frequency.value = 900;
    const airGain = track(audioContext.createGain());
    airGain.gain.value = 0.012;
    airFilter.connect(airGain);
    airGain.connect(output);
    createNoiseSource(audioContext, noiseBuffer, airFilter, track);

    const hour = new Date().getHours();
    const isDay = hour >= 6 && hour < 19;
    const ambienceTone = track(audioContext.createOscillator());
    ambienceTone.type = "sine";
    ambienceTone.frequency.value = isDay ? 1760 : 4200;
    const ambienceToneGain = track(audioContext.createGain());
    ambienceToneGain.gain.value = isDay ? 0.0015 : 0.0007;
    ambienceTone.connect(ambienceToneGain);
    ambienceToneGain.connect(output);
    ambienceTone.start();

    const weatherFilter = track(audioContext.createBiquadFilter());
    weatherFilter.type = "lowpass";
    weatherFilter.frequency.value = 1400;
    const weatherGain = track(audioContext.createGain());
    weatherGain.gain.value = 0;
    weatherFilter.connect(weatherGain);
    weatherGain.connect(output);
    createNoiseSource(audioContext, noiseBuffer, weatherFilter, track);

    const sirenGain = track(audioContext.createGain());
    sirenGain.gain.value = 0;
    sirenGain.connect(output);
    const sirenTone = track(audioContext.createOscillator());
    sirenTone.type = "sine";
    sirenTone.frequency.value = 710;
    sirenTone.connect(sirenGain);
    sirenTone.start();
    const sirenLfo = track(audioContext.createOscillator());
    sirenLfo.type = "sine";
    sirenLfo.frequency.value = 0.8;
    const sirenDepth = track(audioContext.createGain());
    sirenDepth.gain.value = 190;
    sirenLfo.connect(sirenDepth);
    sirenDepth.connect(sirenTone.frequency);
    sirenLfo.start();

    return {
      nodes,
      engineGain,
      engineTone,
      engineHarmonic,
      roadFilter,
      roadGain,
      weatherGain,
      sirenGain,
      oceanGain,
      airGain,
    };
  }

  function applyEngine() {
    if (!graph) return;
    const speed = engineSpeed;
    setParam(graph.engineGain.gain, speed > 0 ? 0.08 + speed * 0.23 : 0, 0.18);
    setParam(graph.engineTone.frequency, 42 + speed * 118, 0.16);
    setParam(graph.engineHarmonic.frequency, 86 + speed * 238, 0.16);
    setParam(graph.roadGain.gain, speed * 0.075, 0.35);
    setParam(graph.roadFilter.frequency, 160 + speed * 560, 0.3);
  }

  function applyToggles() {
    if (!graph) return;
    setParam(graph.sirenGain.gain, sirenActive ? 0.075 : 0, 0.12);
    setParam(graph.weatherGain.gain, weatherActive ? 0.025 : 0, 0.7);
  }

  return {
    start() {
      if (disposed) {
        return Promise.reject(new Error("Audio has been disposed and cannot be started."));
      }
      if (!AudioContextClass) {
        return Promise.reject(
          new Error("Web Audio is unavailable: this browser does not support AudioContext."),
        );
      }
      if (!context) {
        try {
          context = new AudioContextClass();
          graph = buildGraph(context);
          applyEngine();
          applyToggles();
        } catch (error) {
          if (context && context.state !== "closed") context.close().catch(() => {});
          context = null;
          graph = null;
          return Promise.reject(
            new Error(`Unable to initialize Web Audio: ${error.message || error}`),
          );
        }
      }
      if (startPromise) return startPromise;
      startPromise = Promise.resolve()
        .then(() => context.resume())
        .then(() => context)
        .catch((error) => {
          throw new Error(
            `Unable to start audio. Call start() from a user gesture and check browser audio permissions: ${error.message || error}`,
          );
        })
        .finally(() => {
          startPromise = null;
        });
      return startPromise;
    },

    setEngine(speed) {
      const value = Number(speed);
      engineSpeed = Number.isFinite(value)
        ? clamp(value > 1 ? value / 180 : value, 0, 1)
        : 0;
      applyEngine();
    },

    setSiren(active) {
      sirenActive = Boolean(active);
      applyToggles();
    },

    setWeather(active) {
      weatherActive = Boolean(active);
      applyToggles();
    },

    dispose() {
      if (disposed) return Promise.resolve();
      disposed = true;
      const audioContext = context;
      const currentGraph = graph;
      context = null;
      graph = null;
      if (currentGraph) {
        for (const node of currentGraph.nodes) {
          try {
            if (typeof node.stop === "function") node.stop();
          } catch {}
          try {
            node.disconnect();
          } catch {}
        }
      }
      if (audioContext && audioContext.state !== "closed") {
        return audioContext.close().catch(() => {});
      }
      return Promise.resolve();
    },
  };
}
