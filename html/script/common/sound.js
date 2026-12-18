// 観コレ共通の効果音（Issue #339）
// - ON/OFF設定は持たず、常に鳴らす仕様。
// - バッジ獲得とアバターパーツ選択は用意されたMP3を使い、それ以外はWebAudioで合成する。
// - ブラウザの自動再生制限があるため、最初のタップ／キー操作でAudioContextを解放する。
(function () {
  "use strict";

  function resolveSoundUrl(fileName) {
    try {
      const scriptUrl = document.currentScript && document.currentScript.src;
      if (scriptUrl) {
        return new URL(`../../assets/sounds/${fileName}`, scriptUrl).href;
      }
    } catch (err) {
      // URL解決に失敗した場合は、ページ相対パスへフォールバックする。
    }
    return `assets/sounds/${fileName}`;
  }

  const FILE_SOUNDS = {
    badge: {
      url: resolveSoundUrl("badge-get.mp3"),
      volume: 0.85,
      playbackRate: 1,
      fallback: "badgeFallback",
    },
    avatarSelect: {
      url: resolveSoundUrl("avatar-select.mp3"),
      volume: 0.9,
      playbackRate: 1,
      fallback: "select",
    },
    avatarRemove: {
      url: resolveSoundUrl("avatar-select.mp3"),
      volume: 0.7,
      playbackRate: 0.85,
      fallback: "select",
    },
  };

  const PATTERNS = {
    inRange: [
      { frequency: 880, at: 0, duration: 0.14, type: "sine", gain: 0.55 },
      { frequency: 1174.66, at: 0.14, duration: 0.2, type: "sine", gain: 0.55 },
    ],
    select: [
      {
        frequency: 720,
        slideTo: 520,
        at: 0,
        duration: 0.09,
        type: "triangle",
        gain: 0.45,
      },
    ],
    success: [
      { frequency: 783.99, at: 0, duration: 0.13, type: "sine", gain: 0.5 },
      { frequency: 987.77, at: 0.12, duration: 0.2, type: "sine", gain: 0.5 },
    ],
    fail: [
      { frequency: 392, at: 0, duration: 0.18, type: "sine", gain: 0.45 },
      { frequency: 311.13, at: 0.17, duration: 0.28, type: "sine", gain: 0.45 },
    ],
    error: [
      {
        frequency: 180,
        slideTo: 130,
        at: 0,
        duration: 0.2,
        type: "square",
        gain: 0.28,
      },
    ],
    levelUp: [
      { frequency: 523.25, at: 0, duration: 0.16, type: "triangle", gain: 0.55 },
      { frequency: 659.25, at: 0.13, duration: 0.16, type: "triangle", gain: 0.55 },
      { frequency: 783.99, at: 0.26, duration: 0.18, type: "triangle", gain: 0.55 },
      { frequency: 1046.5, at: 0.39, duration: 0.34, type: "triangle", gain: 0.6 },
    ],
    gacha: [
      { frequency: 1046.5, at: 0, duration: 0.14, type: "sine", gain: 0.5 },
      { frequency: 1318.51, at: 0.11, duration: 0.16, type: "sine", gain: 0.5 },
      { frequency: 1567.98, at: 0.22, duration: 0.2, type: "sine", gain: 0.52 },
      { frequency: 2093, at: 0.34, duration: 0.32, type: "sine", gain: 0.45 },
    ],
    coin: [
      { frequency: 1318.51, at: 0, duration: 0.09, type: "square", gain: 0.22 },
      { frequency: 1760, at: 0.08, duration: 0.24, type: "square", gain: 0.22 },
    ],
    badgeFallback: [
      { frequency: 523.25, at: 0, duration: 0.2, type: "triangle", gain: 0.55 },
      { frequency: 659.25, at: 0.16, duration: 0.2, type: "triangle", gain: 0.55 },
      { frequency: 783.99, at: 0.32, duration: 0.24, type: "triangle", gain: 0.58 },
      { frequency: 1046.5, at: 0.5, duration: 0.5, type: "triangle", gain: 0.62 },
    ],
  };

  let audioContext = null;
  let masterGain = null;
  const fileAudioByName = new Map();
  const lastPlayedAt = new Map();

  function ensureAudioContext() {
    if (audioContext) return audioContext;

    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return null;

    try {
      audioContext = new AudioContextClass();
      masterGain = audioContext.createGain();
      masterGain.gain.value = 0.16;
      masterGain.connect(audioContext.destination);
    } catch (err) {
      audioContext = null;
      masterGain = null;
    }
    return audioContext;
  }

  function ensureFileAudio(name) {
    const config = FILE_SOUNDS[name];
    if (!config || typeof Audio === "undefined") return null;
    if (fileAudioByName.has(name)) return fileAudioByName.get(name);

    const audio = new Audio(config.url);
    audio.preload = "auto";
    audio.volume = config.volume;
    audio.playbackRate = config.playbackRate;
    try {
      audio.load();
    } catch (err) {
      // 読み込み失敗時は、再生時のフォールバック音で対応する。
    }
    fileAudioByName.set(name, audio);
    return audio;
  }

  function prime() {
    const context = ensureAudioContext();
    if (context && context.state === "suspended") {
      context.resume().catch(() => {});
    }
    ensureFileAudio("badge");
    ensureFileAudio("avatarSelect");
    ensureFileAudio("avatarRemove");
  }

  function schedulePattern(pattern) {
    const context = ensureAudioContext();
    if (!context || !masterGain || !Array.isArray(pattern)) return;

    const startAt = context.currentTime + 0.01;
    pattern.forEach((note) => {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      const noteStart = startAt + Math.max(0, Number(note.at) || 0);
      const duration = Math.max(0.03, Number(note.duration) || 0.1);
      const noteEnd = noteStart + duration;
      const peakGain = Math.max(0.01, Math.min(1, Number(note.gain) || 0.5));

      oscillator.type = note.type || "sine";
      oscillator.frequency.setValueAtTime(note.frequency, noteStart);
      if (Number.isFinite(note.slideTo) && note.slideTo > 0) {
        oscillator.frequency.exponentialRampToValueAtTime(note.slideTo, noteEnd);
      }

      gain.gain.setValueAtTime(0.0001, noteStart);
      gain.gain.exponentialRampToValueAtTime(peakGain, noteStart + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, noteEnd);

      oscillator.connect(gain);
      gain.connect(masterGain);
      oscillator.start(noteStart);
      oscillator.stop(noteEnd + 0.02);
    });
  }

  function playPattern(name) {
    const pattern = PATTERNS[name];
    if (!pattern) return;

    const context = ensureAudioContext();
    if (!context) return;

    if (context.state === "suspended") {
      context
        .resume()
        .then(() => schedulePattern(pattern))
        .catch(() => {
          // 自動再生制限で解放できない場合は、画面操作を妨げずに諦める。
        });
      return;
    }
    schedulePattern(pattern);
  }

  function playFileSound(name) {
    const config = FILE_SOUNDS[name];
    const audio = ensureFileAudio(name);
    if (!config || !audio) {
      if (config) playPattern(config.fallback);
      return;
    }

    try {
      audio.pause();
      audio.currentTime = 0;
      audio.volume = config.volume;
      audio.playbackRate = config.playbackRate;
      const playPromise = audio.play();
      if (playPromise && typeof playPromise.catch === "function") {
        playPromise.catch(() => playPattern(config.fallback));
      }
    } catch (err) {
      playPattern(config.fallback);
    }
  }

  function play(name, options = {}) {
    if (!name || (!FILE_SOUNDS[name] && !PATTERNS[name])) return false;

    const now = Date.now();
    const previous = lastPlayedAt.get(name) || 0;
    if (name !== "badge" && name !== "levelUp" && now - previous < 100) {
      return false;
    }
    lastPlayedAt.set(name, now);

    const delayMs = Math.max(0, Number(options.delayMs) || 0);
    const run = () => {
      if (FILE_SOUNDS[name]) {
        playFileSound(name);
      } else {
        playPattern(name);
      }
    };

    if (delayMs > 0) {
      window.setTimeout(run, delayMs);
    } else {
      run();
    }
    return true;
  }

  window.addEventListener("pointerdown", prime, { passive: true });
  window.addEventListener("keydown", prime);

  window.KankoreSound = Object.freeze({
    play,
    prime,
  });
})();
