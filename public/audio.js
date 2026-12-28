'use strict';

// All sound goes through here: one looping theme per mode, cross-faded on a mode
// change, plus short effects. Built on Howler (served from /vendor/howler).

const Sound = (() => {
  const MUTE_KEY = 'reelception.muted';
  const THEME_VOLUME = 0.6;
  const THEME_FADE_MS = 1200;

  const reportLoadError = (file) => (id, error) => console.warn(`Sound failed to load: ${file}`, error);

  // Themes are streamed (html5) so the large files do not have to be decoded up front.
  const themes = {};
  for (const mode of ['base', 'fs1', 'fs2', 'fs3']) {
    themes[mode] = new Howl({
      src: [`assets/audio/theme_${mode}.mp3`],
      html5: true,
      loop: true,
      volume: 0,
      preload: mode === 'base',
      onloaderror: reportLoadError(`theme_${mode}.mp3`),
    });
  }

  const sfx = (file, volume = 0.7, options = {}) =>
    new Howl({ src: [`assets/audio/sfx/${file}.ogg`], volume, onloaderror: reportLoadError(`${file}.ogg`), ...options });

  const effects = {
    reelStart: [sfx('reel_start', 0.35)],
    reelStop: [sfx('reel_stop_1', 0.4), sfx('reel_stop_2', 0.4), sfx('reel_stop_3', 0.4)],
    specialLand: [sfx('special_land', 0.9)],
    win: [sfx('win', 0.8)],
  };
  const spinLoop = sfx('reel_spin', 0.45, { loop: true });

  let currentTheme = null;
  let muted = localStorage.getItem(MUTE_KEY) === '1';
  Howler.mute(muted);

  // Theme volumes are ramped here rather than with Howler's fade: the current theme
  // moves towards THEME_VOLUME, every other one towards 0 and is paused when it gets
  // there. This keeps working whatever order the browser allows playback in.
  const RAMP_TICK_MS = 50;
  const RAMP_STEP = THEME_VOLUME / (THEME_FADE_MS / RAMP_TICK_MS);
  const level = Object.fromEntries(Object.keys(themes).map((mode) => [mode, 0]));

  setInterval(() => {
    for (const [mode, theme] of Object.entries(themes)) {
      const target = mode === currentTheme && theme.playing() ? THEME_VOLUME : 0;
      if (level[mode] === target) continue;
      level[mode] = target > level[mode]
        ? Math.min(target, level[mode] + RAMP_STEP)
        : Math.max(target, level[mode] - RAMP_STEP);
      theme.volume(level[mode]);
      if (level[mode] === 0 && mode !== currentTheme && theme.playing()) theme.pause();
    }
  }, RAMP_TICK_MS);

  function startTheme(mode) {
    const theme = themes[mode];
    if (theme.state() === 'unloaded') theme.load();
    if (!theme.playing()) theme.play();
  }

  // Browsers refuse to play sound before the first click or key press, so the first
  // attempt at the theme usually fails. Try again on each interaction until it plays.
  const retry = () => {
    if (currentTheme && !themes[currentTheme].playing()) startTheme(currentTheme);
  };
  document.addEventListener('pointerdown', retry);
  document.addEventListener('keydown', retry);

  return {
    // Cross-fades to the theme for this mode. Does nothing if it is already current.
    setTheme(mode) {
      if (!themes[mode] || mode === currentTheme) return;
      currentTheme = mode;
      startTheme(mode);
    },

    // Plays an effect; where there are several takes, picks one at random.
    play(name) {
      const takes = effects[name];
      if (takes) takes[Math.floor(Math.random() * takes.length)].play();
    },

    startSpin() {
      if (!spinLoop.playing()) spinLoop.play();
    },

    stopSpin() {
      spinLoop.stop();
      spinLoop.rate(1);
    },

    // Anticipation: the spin loop runs faster and louder while a reel is held back.
    setAnticipation(on) {
      spinLoop.rate(on ? 1.35 : 1);
      spinLoop.volume(on ? 0.7 : 0.45);
    },

    isMuted: () => muted,

    setMuted(value) {
      muted = value;
      Howler.mute(muted);
      localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
    },

    currentTheme: () => currentTheme,

    // For checking from the browser console what is actually playing.
    debug: () => ({
      theme: currentTheme,
      playing: Object.keys(themes).filter((mode) => themes[mode].playing()),
      volumes: Object.fromEntries(Object.keys(themes).map((mode) => [mode, Number(level[mode].toFixed(2))])),
      effectsLoaded: Object.fromEntries(Object.entries(effects).map(([name, takes]) => [name, takes.every((t) => t.state() === 'loaded')])),
      spinLoop: { loaded: spinLoop.state() === 'loaded', seconds: Number(spinLoop.duration().toFixed(2)), playing: spinLoop.playing() },
      effectSeconds: Object.fromEntries(Object.entries(effects).map(([name, takes]) => [name, takes.map((t) => Number(t.duration().toFixed(2)))])),
    }),
  };
})();
