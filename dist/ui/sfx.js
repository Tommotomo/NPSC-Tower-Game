const STORAGE_KEY = 'npsc:tower:sfx:v1';
const DEFAULT_SETTINGS = {enabled: true, volume: 0.7};

export const SFX_CATALOG = [
  {id: 'click', label: '기본 클릭'},
  {id: 'panelOpen', label: '수첩 열기'},
  {id: 'panelClose', label: '수첩 닫기'},
  {id: 'paper', label: '종이 넘김'},
  {id: 'footstep', label: '구역 이동'},
  {id: 'dice', label: '다이스 굴림'},
  {id: 'success', label: '판정 성공'},
  {id: 'fail', label: '실패 · 경고'},
  {id: 'send', label: '행동 전송'},
  {id: 'arrive', label: '장면 도착'},
  {id: 'questAccept', label: '의뢰 수락'},
  {id: 'questCancel', label: '의뢰 중단'},
  {id: 'questReady', label: '완료 알림'},
  {id: 'questClaim', label: '보상 획득'},
  {id: 'buy', label: '상점 구매'},
  {id: 'use', label: '아이템 사용'},
  {id: 'ping', label: '지도 · 단서'},
  {id: 'combatEncounter', label: '보스 · 적 조우'},
  {id: 'hitMelee', label: '근접 타격'},
  {id: 'hitPrecision', label: '정밀 타격'},
  {id: 'hitArcane', label: '마력 타격'},
  {id: 'playerHit', label: '아군 피격'},
  {id: 'enemyAmbush', label: '선제공격 경고'},
  {id: 'enemyDefeat', label: '적 격퇴 · 돌파'},
  {id: 'combatGuard', label: '방호 · 무기 교체'},
  {id: 'combatHeal', label: '치유 · 정비'},
  {id: 'combatSkill', label: '전투 기술 · 각성기'},
  {id: 'levelUp', label: '레벨업'},
  {id: 'jobAdvance', label: '전직 · 각성 상승'},
];

const SFX_SET = new Set(SFX_CATALOG.map(item => item.id));

function clampVolume(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return DEFAULT_SETTINGS.volume;
  return Math.max(0, Math.min(1, Math.round(num * 100) / 100));
}

function readStored(storage) {
  if (!storage) return {...DEFAULT_SETTINGS};
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return {...DEFAULT_SETTINGS};
    const parsed = JSON.parse(raw);
    return {
      enabled: typeof parsed?.enabled === 'boolean' ? parsed.enabled : DEFAULT_SETTINGS.enabled,
      volume: clampVolume(parsed?.volume),
    };
  } catch {
    return {...DEFAULT_SETTINGS};
  }
}

function writeStored(storage, settings) {
  if (!storage) return;
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    /* Storage quota or privacy mode should never block audio playback. */
  }
}

function defaultStorage() {
  try {
    return globalThis.localStorage || null;
  } catch {
    return null;
  }
}

function audioContextCtor() {
  return globalThis.AudioContext || globalThis.webkitAudioContext || null;
}

function jitter(center, spread = 0.04) {
  return center * (1 + (Math.random() * 2 - 1) * spread);
}

function createNoiseBuffer(ctx, duration = 0.8) {
  const length = Math.max(1, Math.floor(ctx.sampleRate * duration));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  // Blend white noise with gentle pinking for warmer acoustic textures.
  let b0 = 0, b1 = 0, b2 = 0;
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    b0 = 0.997 * b0 + white * 0.029;
    b1 = 0.985 * b1 + white * 0.032;
    b2 = 0.950 * b2 + white * 0.048;
    data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.42) * 0.65));
  }
  return buffer;
}

function tone(ctx, dest, {
  type = 'sine',
  start = 0,
  duration = 0.1,
  freq = 440,
  endFreq = null,
  gain = 0.2,
  attack = 0.004,
  filterFreq = null,
  filterType = 'lowpass',
  q = 1,
}) {
  const t0 = ctx.currentTime + start;
  const tEnd = t0 + Math.max(0.012, duration);
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(Math.max(20, freq), t0);
  if (endFreq !== null) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), tEnd);
  }
  amp.gain.setValueAtTime(0.0001, t0);
  amp.gain.linearRampToValueAtTime(Math.max(0.0002, gain), t0 + Math.min(attack, duration * 0.4));
  amp.gain.exponentialRampToValueAtTime(0.0001, tEnd);

  if (filterFreq) {
    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(filterFreq, t0);
    filter.Q.setValueAtTime(q, t0);
    osc.connect(filter);
    filter.connect(amp);
  } else {
    osc.connect(amp);
  }
  amp.connect(dest);
  osc.start(t0);
  osc.stop(tEnd + 0.015);
}

function noiseBurst(ctx, dest, noiseBuffer, {
  start = 0,
  duration = 0.08,
  gain = 0.2,
  attack = 0.006,
  filterType = 'bandpass',
  freq = 1200,
  endFreq = null,
  q = 1.4,
}) {
  const t0 = ctx.currentTime + start;
  const dur = Math.max(0.01, duration);
  const tEnd = t0 + dur;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;
  const offset = Math.random() * Math.max(0.01, noiseBuffer.duration - dur - 0.02);

  const filter = ctx.createBiquadFilter();
  filter.type = filterType;
  filter.frequency.setValueAtTime(Math.max(40, freq), t0);
  if (endFreq !== null) {
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), tEnd);
  }
  filter.Q.setValueAtTime(q, t0);

  const amp = ctx.createGain();
  amp.gain.setValueAtTime(0.0001, t0);
  amp.gain.linearRampToValueAtTime(Math.max(0.0002, gain), t0 + Math.min(attack, dur * 0.45));
  amp.gain.exponentialRampToValueAtTime(0.0001, tEnd);

  src.connect(filter);
  filter.connect(amp);
  amp.connect(dest);
  src.start(t0, offset, dur + 0.02);
  src.stop(tEnd + 0.02);
}

function coinClink(ctx, dest, start, baseFreq = 2900, gain = 0.14) {
  const f = jitter(baseFreq, 0.035);
  tone(ctx, dest, {type: 'sine', start, duration: 0.24, freq: f, gain, attack: 0.002});
  tone(ctx, dest, {type: 'sine', start, duration: 0.19, freq: f * 1.49, gain: gain * 0.72, attack: 0.002});
  tone(ctx, dest, {type: 'triangle', start, duration: 0.12, freq: f * 2.13, gain: gain * 0.35, attack: 0.002});
}

function synthesize(ctx, dest, noiseBuffer, id, options = {}) {
  switch (id) {
    case 'click': {
      // Short, dry tactical switch tick.
      noiseBurst(ctx, dest, noiseBuffer, {duration: 0.014, gain: 0.22, attack: 0.001, freq: jitter(2500, 0.08), q: 2.2});
      tone(ctx, dest, {type: 'triangle', duration: 0.022, freq: jitter(1550, 0.05), endFreq: 680, gain: 0.16, attack: 0.001});
      return;
    }
    case 'panelOpen': {
      // Opening a crisp dossier folder / field notebook.
      noiseBurst(ctx, dest, noiseBuffer, {duration: 0.14, gain: 0.24, attack: 0.022, freq: 640, endFreq: 1950, q: 1.25});
      tone(ctx, dest, {type: 'sine', start: 0.01, duration: 0.045, freq: 215, endFreq: 135, gain: 0.11, attack: 0.004});
      return;
    }
    case 'panelClose': {
      // Closing a dossier folder cleanly.
      noiseBurst(ctx, dest, noiseBuffer, {duration: 0.11, gain: 0.2, attack: 0.012, freq: 1680, endFreq: 520, q: 1.35});
      tone(ctx, dest, {type: 'sine', start: 0.045, duration: 0.055, freq: 165, endFreq: 86, gain: 0.14, attack: 0.003});
      return;
    }
    case 'paper': {
      // Soft page turn / disclosure accordion rustle.
      noiseBurst(ctx, dest, noiseBuffer, {duration: 0.09, gain: 0.2, attack: 0.018, freq: jitter(880, 0.08), endFreq: 1760, q: 1.5});
      return;
    }
    case 'footstep': {
      // Three stone-floor footsteps with heel thud + sole grit.
      const steps = [
        {t: 0.0, pitch: 1.0, vol: 1.0},
        {t: 0.155, pitch: 0.92, vol: 0.88},
        {t: 0.315, pitch: 1.04, vol: 0.72},
      ];
      for (const step of steps) {
        const start = step.t + (step.t > 0 ? (Math.random() - 0.5) * 0.014 : 0);
        tone(ctx, dest, {
          type: 'triangle', start, duration: 0.068,
          freq: jitter(145 * step.pitch, 0.06), endFreq: 54 * step.pitch,
          gain: 0.32 * step.vol, attack: 0.003, filterFreq: 340,
        });
        noiseBurst(ctx, dest, noiseBuffer, {
          start: start + 0.006, duration: 0.052,
          gain: 0.22 * step.vol, attack: 0.004,
          freq: jitter(1480 * step.pitch, 0.1), endFreq: 900, q: 1.2,
        });
        noiseBurst(ctx, dest, noiseBuffer, {
          start, duration: 0.016,
          gain: 0.12 * step.vol, attack: 0.001,
          filterType: 'highpass', freq: 2600, q: 0.9,
        });
      }
      return;
    }
    case 'dice': {
      // Polyhedral bone/wood die tumbling and settling across stone/table.
      const hits = [
        [0.000, 0.78], [0.052, 1.00], [0.098, 0.86], [0.148, 0.92],
        [0.206, 0.70], [0.274, 0.54], [0.352, 0.38], [0.430, 0.24],
      ];
      for (const [baseT, amp] of hits) {
        const start = baseT + (baseT > 0 ? (Math.random() - 0.5) * 0.008 : 0);
        const f1 = jitter(760, 0.14);
        const f2 = jitter(1960, 0.12);
        const f3 = jitter(3450, 0.10);
        tone(ctx, dest, {type: 'triangle', start, duration: 0.036, freq: f1, endFreq: f1 * 0.74, gain: 0.21 * amp, attack: 0.001});
        tone(ctx, dest, {type: 'sine', start, duration: 0.028, freq: f2, endFreq: f2 * 0.86, gain: 0.15 * amp, attack: 0.001});
        tone(ctx, dest, {type: 'sine', start, duration: 0.018, freq: f3, gain: 0.08 * amp, attack: 0.001});
        noiseBurst(ctx, dest, noiseBuffer, {start, duration: 0.018, gain: 0.22 * amp, attack: 0.001, freq: jitter(2200, 0.14), q: 2.0});
      }
      return;
    }
    case 'success': {
      // Crisp two-note confirmation chime.
      tone(ctx, dest, {type: 'sine', start: 0.0, duration: 0.24, freq: 659.25, gain: 0.2, attack: 0.005});
      tone(ctx, dest, {type: 'triangle', start: 0.0, duration: 0.16, freq: 1318.5, gain: 0.06, attack: 0.005});
      tone(ctx, dest, {type: 'sine', start: 0.09, duration: 0.34, freq: 987.77, gain: 0.22, attack: 0.006});
      tone(ctx, dest, {type: 'triangle', start: 0.09, duration: 0.24, freq: 1975.5, gain: 0.055, attack: 0.006});
      return;
    }
    case 'fail': {
      // Low, restrained negative / blocked double-thud.
      tone(ctx, dest, {type: 'triangle', start: 0.0, duration: 0.12, freq: 218, endFreq: 185, gain: 0.24, attack: 0.004, filterFreq: 520});
      tone(ctx, dest, {type: 'triangle', start: 0.1, duration: 0.18, freq: 162, endFreq: 128, gain: 0.24, attack: 0.004, filterFreq: 420});
      noiseBurst(ctx, dest, noiseBuffer, {start: 0.0, duration: 0.03, gain: 0.1, attack: 0.002, freq: 520, q: 1.5});
      return;
    }
    case 'send': {
      // Mechanical typewriter / field telegraph key clack.
      noiseBurst(ctx, dest, noiseBuffer, {duration: 0.018, gain: 0.3, attack: 0.001, freq: jitter(2750, 0.07), q: 1.9});
      tone(ctx, dest, {type: 'triangle', duration: 0.036, freq: jitter(255, 0.05), endFreq: 112, gain: 0.22, attack: 0.001});
      tone(ctx, dest, {type: 'sine', start: 0.004, duration: 0.03, freq: jitter(1480, 0.06), endFreq: 1180, gain: 0.09, attack: 0.001});
      return;
    }
    case 'arrive': {
      // Subtle dossier page settle + soft radio chime when new scene arrives.
      noiseBurst(ctx, dest, noiseBuffer, {duration: 0.075, gain: 0.13, attack: 0.016, freq: 820, endFreq: 1450, q: 1.4});
      tone(ctx, dest, {type: 'sine', start: 0.02, duration: 0.24, freq: 440, gain: 0.12, attack: 0.018});
      tone(ctx, dest, {type: 'sine', start: 0.1, duration: 0.32, freq: 659.25, gain: 0.14, attack: 0.02});
      return;
    }
    case 'questAccept': {
      // Heavy wax/ink seal stamp thud + quiet confirmation tone.
      tone(ctx, dest, {type: 'triangle', start: 0.0, duration: 0.095, freq: 138, endFreq: 46, gain: 0.36, attack: 0.002, filterFreq: 380});
      noiseBurst(ctx, dest, noiseBuffer, {start: 0.004, duration: 0.048, gain: 0.26, attack: 0.002, freq: 1050, endFreq: 600, q: 1.3});
      tone(ctx, dest, {type: 'sine', start: 0.068, duration: 0.22, freq: 523.25, gain: 0.14, attack: 0.006});
      return;
    }
    case 'questCancel': {
      // Folded paper dismissal + soft downward mute.
      noiseBurst(ctx, dest, noiseBuffer, {duration: 0.12, gain: 0.2, attack: 0.014, freq: 1520, endFreq: 480, q: 1.4});
      tone(ctx, dest, {type: 'sine', start: 0.02, duration: 0.11, freq: 349.23, endFreq: 293.66, gain: 0.14, attack: 0.006});
      tone(ctx, dest, {type: 'sine', start: 0.1, duration: 0.16, freq: 246.94, endFreq: 207.65, gain: 0.12, attack: 0.006});
      return;
    }
    case 'questReady': {
      // Gentle coin glint + rising two-note quest-ready notification.
      coinClink(ctx, dest, 0.0, 3150, 0.1);
      tone(ctx, dest, {type: 'sine', start: 0.055, duration: 0.2, freq: 783.99, gain: 0.15, attack: 0.006});
      tone(ctx, dest, {type: 'sine', start: 0.14, duration: 0.32, freq: 1046.5, gain: 0.17, attack: 0.006});
      return;
    }
    case 'questClaim': {
      // Cascading bronze/gold coins + rewarding triad arpeggio.
      coinClink(ctx, dest, 0.0, 2750, 0.13);
      coinClink(ctx, dest, 0.065, 3280, 0.14);
      coinClink(ctx, dest, 0.135, 3820, 0.11);
      const chord = [523.25, 659.25, 783.99, 1046.5];
      chord.forEach((freq, idx) => {
        tone(ctx, dest, {
          type: 'sine', start: 0.04 + idx * 0.055, duration: 0.36,
          freq, gain: 0.13, attack: 0.006,
        });
      });
      return;
    }
    case 'buy': {
      // Two metallic coins set down onto a wooden counter.
      tone(ctx, dest, {type: 'triangle', start: 0.0, duration: 0.045, freq: 240, endFreq: 115, gain: 0.18, attack: 0.002});
      coinClink(ctx, dest, 0.01, 2720, 0.16);
      coinClink(ctx, dest, 0.09, 3420, 0.13);
      return;
    }
    case 'use': {
      const itemId = String(options.itemId || '').toLowerCase();
      if (itemId.includes('potion')) {
        // Liquid potion gulp + soft warm sparkle.
        tone(ctx, dest, {type: 'sine', start: 0.0, duration: 0.075, freq: 320, endFreq: 540, gain: 0.2, attack: 0.008});
        tone(ctx, dest, {type: 'sine', start: 0.075, duration: 0.08, freq: 410, endFreq: 680, gain: 0.19, attack: 0.008});
        tone(ctx, dest, {type: 'sine', start: 0.16, duration: 0.24, freq: 784, endFreq: 988, gain: 0.13, attack: 0.012});
        return;
      }
      if (itemId.includes('bell')) {
        // Clear brass handbell chime.
        tone(ctx, dest, {type: 'sine', start: 0.0, duration: 0.52, freq: 1180, gain: 0.2, attack: 0.002});
        tone(ctx, dest, {type: 'sine', start: 0.0, duration: 0.38, freq: 2376, gain: 0.11, attack: 0.002});
        tone(ctx, dest, {type: 'triangle', start: 0.0, duration: 0.24, freq: 3585, gain: 0.055, attack: 0.002});
        return;
      }
      if (itemId.includes('candle')) {
        // Match strike + soft candle flame whoosh.
        noiseBurst(ctx, dest, noiseBuffer, {start: 0.0, duration: 0.032, gain: 0.24, attack: 0.002, freq: 3200, q: 1.8});
        noiseBurst(ctx, dest, noiseBuffer, {start: 0.035, duration: 0.18, gain: 0.2, attack: 0.035, freq: 560, endFreq: 940, q: 1.1});
        return;
      }
      if (itemId.includes('hammer') || itemId.includes('ore')) {
        // Metallic crafting strike.
        tone(ctx, dest, {type: 'triangle', start: 0.0, duration: 0.05, freq: 190, endFreq: 85, gain: 0.22, attack: 0.001});
        tone(ctx, dest, {type: 'sine', start: 0.0, duration: 0.26, freq: 1740, gain: 0.16, attack: 0.001});
        tone(ctx, dest, {type: 'sine', start: 0.0, duration: 0.2, freq: 2990, gain: 0.1, attack: 0.001});
        return;
      }
      // General field tool / parchment item use.
      noiseBurst(ctx, dest, noiseBuffer, {start: 0.0, duration: 0.026, gain: 0.22, attack: 0.002, freq: 1950, q: 1.8});
      tone(ctx, dest, {type: 'triangle', start: 0.015, duration: 0.075, freq: 880, endFreq: 620, gain: 0.14, attack: 0.003});
      noiseBurst(ctx, dest, noiseBuffer, {start: 0.04, duration: 0.09, gain: 0.16, attack: 0.015, freq: 920, endFreq: 1620, q: 1.4});
      return;
    }
    case 'ping': {
      // Tactical map / clue focus ping.
      tone(ctx, dest, {type: 'sine', start: 0.0, duration: 0.13, freq: jitter(1320, 0.02), gain: 0.14, attack: 0.003});
      tone(ctx, dest, {type: 'sine', start: 0.0, duration: 0.07, freq: 2640, gain: 0.045, attack: 0.002});
      return;
    }
    case 'combatEncounter': {
      // Tense war-drum thump + low muted brass fifth when locking onto a boss or hostile monster.
      const isBoss = Boolean(options.boss);
      tone(ctx, dest, {type: 'triangle', start: 0.0, duration: 0.22, freq: isBoss ? 92 : 112, endFreq: isBoss ? 36 : 46, gain: isBoss ? 0.4 : 0.32, attack: 0.003, filterFreq: 320});
      noiseBurst(ctx, dest, noiseBuffer, {start: 0.0, duration: 0.045, gain: 0.18, attack: 0.002, freq: 1750, q: 1.8});
      tone(ctx, dest, {type: 'sawtooth', start: 0.03, duration: isBoss ? 0.44 : 0.32, freq: 146.83, gain: 0.12, attack: 0.02, filterFreq: 480, q: 1.2});
      tone(ctx, dest, {type: 'sawtooth', start: 0.05, duration: isBoss ? 0.42 : 0.3, freq: 220, gain: 0.1, attack: 0.025, filterFreq: 560, q: 1.2});
      if (isBoss) {
        tone(ctx, dest, {type: 'triangle', start: 0.16, duration: 0.28, freq: 73.42, endFreq: 38, gain: 0.34, attack: 0.004, filterFreq: 260});
        tone(ctx, dest, {type: 'sine', start: 0.16, duration: 0.36, freq: 233.08, gain: 0.09, attack: 0.02});
      }
      return;
    }
    case 'hitMelee': {
      // Crisp blade/weapon swing whoosh followed by heavy kinetic impact and brief steel ring.
      noiseBurst(ctx, dest, noiseBuffer, {start: 0.0, duration: 0.055, gain: 0.22, attack: 0.006, freq: jitter(860, 0.07), endFreq: 2550, q: 1.3});
      tone(ctx, dest, {type: 'triangle', start: 0.042, duration: 0.115, freq: jitter(188, 0.06), endFreq: 48, gain: 0.38, attack: 0.002, filterFreq: 540});
      noiseBurst(ctx, dest, noiseBuffer, {start: 0.042, duration: 0.068, gain: 0.3, attack: 0.002, freq: jitter(1380, 0.08), endFreq: 460, q: 1.15});
      tone(ctx, dest, {type: 'sine', start: 0.045, duration: 0.09, freq: jitter(2280, 0.04), endFreq: 1820, gain: 0.085, attack: 0.001});
      return;
    }
    case 'hitPrecision': {
      // Taut bow/thrown whip followed by sharp vital-point puncture snap and glint.
      tone(ctx, dest, {type: 'triangle', start: 0.0, duration: 0.044, freq: jitter(1560, 0.05), endFreq: 440, gain: 0.17, attack: 0.002});
      noiseBurst(ctx, dest, noiseBuffer, {start: 0.0, duration: 0.034, gain: 0.18, attack: 0.002, filterType: 'highpass', freq: 3100, q: 0.9});
      noiseBurst(ctx, dest, noiseBuffer, {start: 0.038, duration: 0.03, gain: 0.3, attack: 0.001, freq: jitter(2850, 0.06), q: 2.0});
      tone(ctx, dest, {type: 'triangle', start: 0.038, duration: 0.078, freq: jitter(225, 0.05), endFreq: 68, gain: 0.27, attack: 0.001, filterFreq: 640});
      tone(ctx, dest, {type: 'sine', start: 0.042, duration: 0.13, freq: jitter(2680, 0.03), gain: 0.095, attack: 0.001});
      tone(ctx, dest, {type: 'sine', start: 0.042, duration: 0.08, freq: 4020, gain: 0.045, attack: 0.001});
      return;
    }
    case 'hitArcane': {
      // Rising aether charge into resonant pulse burst and crystalline harmonic shimmer.
      tone(ctx, dest, {type: 'sine', start: 0.0, duration: 0.072, freq: jitter(340, 0.04), endFreq: 940, gain: 0.17, attack: 0.008});
      tone(ctx, dest, {type: 'triangle', start: 0.0, duration: 0.068, freq: 510, endFreq: 1380, gain: 0.08, attack: 0.008});
      tone(ctx, dest, {type: 'sine', start: 0.058, duration: 0.17, freq: jitter(158, 0.05), endFreq: 46, gain: 0.33, attack: 0.003, filterFreq: 480});
      noiseBurst(ctx, dest, noiseBuffer, {start: 0.058, duration: 0.125, gain: 0.23, attack: 0.004, freq: 2150, endFreq: 720, q: 1.7});
      tone(ctx, dest, {type: 'sine', start: 0.064, duration: 0.24, freq: 1174.66, gain: 0.11, attack: 0.004});
      tone(ctx, dest, {type: 'sine', start: 0.08, duration: 0.22, freq: 1760, gain: 0.075, attack: 0.006});
      return;
    }
    case 'playerHit': {
      // Blunt armor/body thud with darker low-mid grit and tense minor-second alert ring.
      tone(ctx, dest, {type: 'triangle', start: 0.0, duration: 0.14, freq: jitter(132, 0.05), endFreq: 36, gain: 0.4, attack: 0.002, filterFreq: 350});
      noiseBurst(ctx, dest, noiseBuffer, {start: 0.0, duration: 0.095, gain: 0.28, attack: 0.002, freq: jitter(580, 0.08), endFreq: 175, q: 1.2});
      tone(ctx, dest, {type: 'sawtooth', start: 0.012, duration: 0.11, freq: 277.18, endFreq: 215, gain: 0.095, attack: 0.003, filterFreq: 740});
      tone(ctx, dest, {type: 'sawtooth', start: 0.012, duration: 0.11, freq: 293.66, endFreq: 228, gain: 0.09, attack: 0.003, filterFreq: 740});
      return;
    }
    case 'enemyAmbush': {
      // Sudden downward predator lunge warning sting + rushing wind snap.
      tone(ctx, dest, {type: 'triangle', start: 0.0, duration: 0.135, freq: 880, endFreq: 235, gain: 0.22, attack: 0.003, filterFreq: 1800});
      tone(ctx, dest, {type: 'sawtooth', start: 0.0, duration: 0.13, freq: 440, endFreq: 118, gain: 0.13, attack: 0.004, filterFreq: 1200});
      noiseBurst(ctx, dest, noiseBuffer, {start: 0.008, duration: 0.1, gain: 0.24, attack: 0.005, freq: 1650, endFreq: 420, q: 1.35});
      return;
    }
    case 'enemyDefeat': {
      // Weighty collapse thud followed by a crisp, restrained tactical victory triad.
      tone(ctx, dest, {type: 'triangle', start: 0.0, duration: 0.14, freq: 118, endFreq: 38, gain: 0.32, attack: 0.003, filterFreq: 340});
      noiseBurst(ctx, dest, noiseBuffer, {start: 0.0, duration: 0.095, gain: 0.18, attack: 0.004, freq: 940, endFreq: 340, q: 1.2});
      const notes = [587.33, 739.99, 880, 1174.66];
      notes.forEach((freq, idx) => {
        tone(ctx, dest, {type: 'sine', start: 0.065 + idx * 0.055, duration: idx === 3 ? 0.42 : 0.26, freq, gain: idx === 3 ? 0.18 : 0.14, attack: 0.005});
        if (idx >= 2) {
          tone(ctx, dest, {type: 'triangle', start: 0.065 + idx * 0.055, duration: 0.22, freq: freq * 2, gain: 0.035, attack: 0.005});
        }
      });
      return;
    }
    case 'combatGuard': {
      // Solid shield/weapon steel lock + stabilizing fifth resonance (shorter draw when swapping weapons).
      const swap = Boolean(options.swap);
      tone(ctx, dest, {type: 'triangle', start: 0.0, duration: 0.068, freq: jitter(245, 0.04), endFreq: 112, gain: 0.26, attack: 0.002, filterFreq: 680});
      noiseBurst(ctx, dest, noiseBuffer, {start: 0.0, duration: swap ? 0.048 : 0.032, gain: 0.24, attack: 0.002, freq: swap ? 2900 : 2550, endFreq: swap ? 1500 : 1900, q: 2.1});
      tone(ctx, dest, {type: 'sine', start: 0.012, duration: swap ? 0.14 : 0.25, freq: swap ? 1480 : 659.25, gain: swap ? 0.11 : 0.15, attack: 0.002});
      if (!swap) {
        tone(ctx, dest, {type: 'sine', start: 0.035, duration: 0.28, freq: 987.77, gain: 0.14, attack: 0.004});
      }
      return;
    }
    case 'combatHeal': {
      // Gentle breath/balm shimmer + warm ascending major-seventh restorative arpeggio.
      noiseBurst(ctx, dest, noiseBuffer, {start: 0.0, duration: 0.15, gain: 0.11, attack: 0.025, freq: 520, endFreq: 1260, q: 1.3});
      const notes = [523.25, 659.25, 783.99, 987.77];
      notes.forEach((freq, idx) => {
        tone(ctx, dest, {type: 'sine', start: 0.02 + idx * 0.052, duration: 0.3, freq, gain: 0.13, attack: 0.014});
      });
      return;
    }
    case 'combatSkill': {
      // Focused combat skill activation with mode/awakening harmonic accents.
      const awakening = Boolean(options.awakening);
      const mode = options.mode || 'standard';
      tone(ctx, dest, {type: 'triangle', start: 0.0, duration: 0.072, freq: jitter(460, 0.04), endFreq: awakening ? 1180 : 940, gain: 0.2, attack: 0.004});
      noiseBurst(ctx, dest, noiseBuffer, {start: 0.038, duration: 0.085, gain: 0.22, attack: 0.004, freq: 2150, endFreq: 860, q: 1.5});
      tone(ctx, dest, {type: 'sine', start: 0.048, duration: 0.22, freq: 783.99, gain: 0.15, attack: 0.004});
      tone(ctx, dest, {type: 'sine', start: 0.065, duration: 0.26, freq: 1174.66, gain: 0.11, attack: 0.005});
      if (mode === 'ability') {
        tone(ctx, dest, {type: 'sine', start: 0.085, duration: 0.28, freq: 1567.98, gain: 0.095, attack: 0.008});
      } else if (mode === 'trait') {
        tone(ctx, dest, {type: 'triangle', start: 0.042, duration: 0.12, freq: 165, endFreq: 54, gain: 0.28, attack: 0.002, filterFreq: 460});
      }
      if (awakening) {
        tone(ctx, dest, {type: 'triangle', start: 0.045, duration: 0.24, freq: 110, endFreq: 48, gain: 0.34, attack: 0.003, filterFreq: 340});
        tone(ctx, dest, {type: 'sine', start: 0.11, duration: 0.38, freq: 1567.98, gain: 0.12, attack: 0.008});
      }
      return;
    }
    case 'levelUp': {
      // Bright ascending celesta/bell arpeggio with subtle air shimmer; richer bloom on 5-level milestones.
      const milestone = Boolean(options.milestone);
      noiseBurst(ctx, dest, noiseBuffer, {start: 0.0, duration: 0.18, gain: 0.095, attack: 0.03, freq: 1100, endFreq: 3200, q: 1.5});
      const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51];
      notes.forEach((freq, idx) => {
        const start = idx * 0.062;
        const last = idx === notes.length - 1;
        tone(ctx, dest, {type: 'sine', start, duration: last ? 0.54 : 0.28, freq, gain: last ? 0.2 : 0.14, attack: 0.004});
        tone(ctx, dest, {type: 'triangle', start, duration: last ? 0.38 : 0.18, freq: freq * 2, gain: last ? 0.055 : 0.035, attack: 0.004});
      });
      if (milestone) {
        tone(ctx, dest, {type: 'triangle', start: 0.0, duration: 0.42, freq: 261.63, gain: 0.16, attack: 0.012, filterFreq: 760});
        tone(ctx, dest, {type: 'sine', start: 0.25, duration: 0.58, freq: 1567.98, gain: 0.11, attack: 0.01});
      }
      return;
    }
    case 'jobAdvance': {
      // Ceremonial rank-up / awakening fanfare with grounded drum resonance and rising harmonic brass/bell chord.
      const stage = Math.max(1, Number(options.stage) || 1);
      const grand = stage >= 3;
      const apex = stage >= 6;
      tone(ctx, dest, {type: 'triangle', start: 0.0, duration: 0.24, freq: grand ? 96 : 112, endFreq: 44, gain: grand ? 0.36 : 0.28, attack: 0.003, filterFreq: 340});
      noiseBurst(ctx, dest, noiseBuffer, {start: 0.0, duration: 0.06, gain: 0.18, attack: 0.003, freq: 1950, endFreq: 900, q: 1.8});
      if (grand) {
        tone(ctx, dest, {type: 'sawtooth', start: 0.04, duration: 0.68, freq: 146.83, gain: 0.11, attack: 0.03, filterFreq: 520, q: 1.1});
      }
      const progression = [293.66, 440, 587.33, 739.99, 880, 1174.66];
      progression.forEach((freq, idx) => {
        const start = 0.04 + idx * 0.072;
        const last = idx === progression.length - 1;
        tone(ctx, dest, {type: 'sine', start, duration: last ? 0.72 : 0.34, freq, gain: last ? 0.2 : 0.13, attack: 0.008});
        if (idx >= 2) {
          tone(ctx, dest, {type: 'sawtooth', start, duration: last ? 0.62 : 0.26, freq, gain: last ? 0.065 : 0.045, attack: 0.012, filterFreq: 1400, q: 1.0});
        }
      });
      if (grand) {
        tone(ctx, dest, {type: 'sine', start: 0.42, duration: 0.74, freq: 1479.98, gain: apex ? 0.13 : 0.095, attack: 0.014});
      }
      if (apex) {
        tone(ctx, dest, {type: 'triangle', start: 0.48, duration: 0.8, freq: 1760, gain: 0.08, attack: 0.016});
      }
      return;
    }
  }
}

export function createSfx({storage = defaultStorage(), createContext} = {}) {
  let settings = readStored(storage);
  const listeners = new Set();
  let ctx = null;
  let master = null;
  let noiseBuffer = null;

  function masterLevel() {
    if (!settings.enabled || settings.volume <= 0) return 0;
    // Perceptual loudness curve so the volume slider feels natural.
    return Math.pow(settings.volume, 1.5) * 0.85;
  }

  function syncGain() {
    if (!ctx || !master) return;
    try {
      master.gain.setTargetAtTime(masterLevel(), ctx.currentTime, 0.012);
    } catch {
      master.gain.value = masterLevel();
    }
  }

  function ensureContext() {
    if (ctx) return ctx;
    const make = createContext || (() => {
      const Ctor = audioContextCtor();
      return Ctor ? new Ctor() : null;
    });
    try {
      ctx = make();
      if (!ctx) return null;
      master = ctx.createGain();
      master.gain.value = masterLevel();
      if (typeof ctx.createDynamicsCompressor === 'function') {
        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -12;
        comp.knee.value = 12;
        comp.ratio.value = 4;
        comp.attack.value = 0.003;
        comp.release.value = 0.12;
        master.connect(comp);
        comp.connect(ctx.destination);
      } else {
        master.connect(ctx.destination);
      }
      noiseBuffer = createNoiseBuffer(ctx);
      return ctx;
    } catch {
      ctx = null;
      master = null;
      noiseBuffer = null;
      return null;
    }
  }

  function notify() {
    const snap = getSettings();
    for (const fn of listeners) {
      try { fn(snap); } catch { /* Listener errors must not break audio updates. */ }
    }
  }

  function persist() {
    writeStored(storage, settings);
    syncGain();
    notify();
  }

  function getSettings() {
    return {...settings};
  }

  function setEnabled(enabled) {
    const next = Boolean(enabled);
    if (settings.enabled === next) return getSettings();
    settings = {...settings, enabled: next};
    persist();
    return getSettings();
  }

  function toggleEnabled() {
    return setEnabled(!settings.enabled);
  }

  function setVolume(volume) {
    const clamped = clampVolume(volume);
    const autoEnable = clamped > 0 && !settings.enabled;
    if (settings.volume === clamped && !autoEnable) return getSettings();
    settings = {enabled: autoEnable ? true : settings.enabled, volume: clamped};
    persist();
    return getSettings();
  }

  function unlock() {
    if (!settings.enabled || settings.volume <= 0) return false;
    const audio = ensureContext();
    if (!audio) return false;
    if (audio.state === 'suspended' && typeof audio.resume === 'function') {
      audio.resume().catch(() => {});
    }
    return true;
  }

  function play(id, options = {}) {
    if (!SFX_SET.has(id)) return false;
    if (!settings.enabled || settings.volume <= 0) return false;
    const audio = ensureContext();
    if (!audio || !master || !noiseBuffer) return false;
    const trigger = () => {
      try {
        syncGain();
        synthesize(audio, master, noiseBuffer, id, options);
      } catch {
        /* Audio synthesis should never interrupt gameplay. */
      }
    };
    if (audio.state === 'suspended' && typeof audio.resume === 'function') {
      audio.resume().then(trigger).catch(() => {});
    } else {
      trigger();
    }
    return true;
  }

  function playSequence(steps) {
    if (!Array.isArray(steps) || !steps.length) return false;
    let played = false;
    for (const step of steps) {
      if (!step || !SFX_SET.has(step.id)) continue;
      const delay = Math.max(0, Number(step.delay) || 0);
      if (delay <= 0) {
        if (play(step.id, step.options)) played = true;
      } else {
        played = true;
        setTimeout(() => { play(step.id, step.options); }, delay);
      }
    }
    return played;
  }

  function subscribe(listener) {
    if (typeof listener !== 'function') return () => {};
    listeners.add(listener);
    return () => listeners.delete(listener);
  }

  return {
    getSettings,
    setEnabled,
    toggleEnabled,
    setVolume,
    unlock,
    play,
    playSequence,
    subscribe,
  };
}

export const sfx = createSfx();

const ATTACK_SFX = {
  melee: 'hitMelee',
  precision: 'hitPrecision',
  arcane: 'hitArcane',
  skill: 'combatSkill',
};

function levelUpStep(beforeLevel, afterLevel, delay = 0) {
  if (!Number.isFinite(beforeLevel) || !Number.isFinite(afterLevel) || afterLevel <= beforeLevel) return null;
  const milestone = Math.floor(afterLevel / 5) > Math.floor(beforeLevel / 5);
  return {id: 'levelUp', delay, options: {milestone}};
}

/**
 * Resolve combat, encounter & progression sound sequence for a committed or staged turn.
 * phase: 'dispatch' (immediately on player click) | 'resolve' (after AI reply commits) | 'local' (non-AI instant resolve)
 */
export function combatSfxForTurn(entries = [], {
  beforeEncounters = [],
  afterEncounters = [],
  beforeLevel = null,
  afterLevel = null,
  phase = 'local',
} = {}) {
  const list = Array.isArray(entries) ? entries : [];
  const hit = list.find(entry => entry?.combatHit)?.combatHit || null;
  const strike = list.find(entry => entry?.enemyStrike)?.enemyStrike || null;
  const tactic = list.find(entry => entry?.combatTactic)?.combatTactic || null;
  const eventEntry = list.find(entry => typeof entry?.cityEvent === 'string');
  const cityEvent = eventEntry?.cityEvent || '';
  const beforeNames = new Set((beforeEncounters || []).map(e => e?.name).filter(Boolean));
  const newEncounters = (afterEncounters || []).filter(e => e?.name && !beforeNames.has(e.name));
  const newBoss = newEncounters.some(e => e?.kind === '구역 보스');
  const appendLevelUp = steps => {
    const lastDelay = steps.length ? steps.at(-1).delay : 0;
    const lv = levelUpStep(beforeLevel, afterLevel, steps.length ? lastDelay + 320 : 0);
    if (lv) steps.push(lv);
    return steps;
  };

  const steps = [];

  if (phase === 'dispatch') {
    if (hit) {
      steps.push({id: ATTACK_SFX[hit.attack] || 'hitMelee', delay: 0});
      return steps;
    }
    if (tactic?.kind === 'defend') {
      steps.push({id: 'combatGuard', delay: 0});
      return steps;
    }
    if (tactic?.kind === 'retreat') {
      steps.push({id: 'footstep', delay: 0});
      return steps;
    }
    if (strike?.kind === 'opening') {
      steps.push({id: 'enemyAmbush', delay: 0});
      return steps;
    }
    if (cityEvent.endsWith('-rush')) {
      steps.push({id: 'playerHit', delay: 0});
      return steps;
    }
    if (cityEvent.endsWith('-safe-rest') || (cityEvent.includes('-support-') && /HP \+/.test(eventEntry?.text || ''))) {
      steps.push({id: 'combatHeal', delay: 0});
      return steps;
    }
    return steps;
  }

  if (phase === 'resolve') {
    if (strike && strike.damage > 0) {
      steps.push({id: 'playerHit', delay: 0});
    }
    if (hit?.hp === 0) {
      steps.push({id: 'enemyDefeat', delay: strike ? 240 : 0});
      return appendLevelUp(steps);
    }
    if (!hit && (cityEvent.endsWith('-response') || cityEvent.endsWith('-monster-response') || cityEvent.endsWith('-rush'))) {
      steps.push({id: 'enemyDefeat', delay: strike ? 220 : 0});
      return appendLevelUp(steps);
    }
    if (!strike && newEncounters.length) {
      steps.push({id: 'combatEncounter', delay: 0, options: {boss: newBoss}});
    }
    return appendLevelUp(steps);
  }

  // phase === 'local': play complete choreography in one smooth sequence.
  if (hit) {
    steps.push({id: ATTACK_SFX[hit.attack] || 'hitMelee', delay: 0});
    if (strike && strike.damage > 0) steps.push({id: 'playerHit', delay: 220});
    if (hit.hp === 0) steps.push({id: 'enemyDefeat', delay: strike ? 450 : 250});
    return appendLevelUp(steps);
  }
  if (tactic?.kind === 'defend') {
    steps.push({id: 'combatGuard', delay: 0});
    if (strike && strike.damage > 0) steps.push({id: 'playerHit', delay: 190});
    return appendLevelUp(steps);
  }
  if (tactic?.kind === 'retreat') {
    steps.push({id: 'footstep', delay: 0});
    return appendLevelUp(steps);
  }
  if (strike?.kind === 'opening') {
    steps.push({id: 'enemyAmbush', delay: 0});
    steps.push({id: 'playerHit', delay: 145});
    return appendLevelUp(steps);
  }
  if (cityEvent.endsWith('-rush')) {
    steps.push({id: 'playerHit', delay: 0});
    steps.push({id: 'enemyDefeat', delay: 230});
    return appendLevelUp(steps);
  }
  if (cityEvent.endsWith('-response') || cityEvent.endsWith('-monster-response')) {
    steps.push({id: 'enemyDefeat', delay: 0});
    return appendLevelUp(steps);
  }
  if (cityEvent.endsWith('-safe-rest') || (cityEvent.includes('-support-') && /HP \+/.test(eventEntry?.text || ''))) {
    steps.push({id: 'combatHeal', delay: 0});
    return appendLevelUp(steps);
  }
  if (newEncounters.length) {
    steps.push({id: 'combatEncounter', delay: 0, options: {boss: newBoss}});
  }
  return appendLevelUp(steps);
}

export function combatSfxForJob(action, {
  skill = null,
  mode = 'standard',
  resolvedEvent = '',
  stage = 1,
  beforeLevel = null,
  afterLevel = null,
} = {}) {
  if (action === 'job-rest') return [{id: 'combatHeal', delay: 0}];
  if (action === 'job-equip') return [{id: 'combatGuard', delay: 0, options: {swap: true}}];
  if (action === 'job-advance') return [{id: 'jobAdvance', delay: 0, options: {stage: Math.max(1, Number(stage) || 1)}}];
  if (action === 'job-use') {
    const effect = skill?.effect || '';
    const awakening = skill?.kind === '각성기';
    const steps = [];
    if (effect === 'guard') steps.push({id: 'combatGuard', delay: 0});
    else if (effect === 'recover' || effect === 'rally') steps.push({id: 'combatHeal', delay: 0});
    else steps.push({id: 'combatSkill', delay: 0, options: {mode, awakening}});
    if (resolvedEvent.endsWith('-response')) steps.push({id: 'enemyDefeat', delay: 220});
    else if (resolvedEvent.endsWith('-trace')) steps.push({id: 'combatEncounter', delay: 200});
    const lv = levelUpStep(beforeLevel, afterLevel, steps.at(-1).delay + 300);
    if (lv) steps.push(lv);
    return steps;
  }
  return [{id: 'success', delay: 0}];
}

export function sfxHeaderButton(settings = sfx.getSettings()) {
  const on = Boolean(settings.enabled && settings.volume > 0);
  const pct = Math.round(clampVolume(settings.volume) * 100);
  const title = on ? `효과음 켜짐 (${pct}%) — 클릭해 끄기` : '효과음 꺼짐 — 클릭해 켜기';
  const icon = on
    ? '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="square" stroke-linejoin="miter"><path d="M11 5L6 9H3v6h3l5 4V5z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.8 5.5a9 9 0 0 1 0 13"/></svg>'
    : '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="square" stroke-linejoin="miter"><path d="M11 5L6 9H3v6h3l5 4V5z"/><path d="M22 9l-6 6"/><path d="M16 9l6 6"/></svg>';
  return `<button type="button" id="sfx-toggle" class="topbutton sfx-toggle dossier-mono${on ? ' is-on' : ' is-muted'}" data-act="toggle-sfx" aria-pressed="${on}" aria-label="${title}" title="${title}"><span class="sfx-toggle-icon" aria-hidden="true">${icon}</span><span class="sfx-toggle-label">${on ? 'SFX' : 'MUTE'}</span></button>`;
}

export function looksLikeDiceDeclaration(text) {
  if (typeof text !== 'string') return false;
  return /(?:주사위|다이스|\b\d*d(?:4|6|8|10|12|20|100)\b)/i.test(text);
}
