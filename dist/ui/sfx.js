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
  {id: 'meow', label: '고양이 울음'},
  {id: 'bark', label: '강아지 짖음'},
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

const SHAPER_CURVES = new Map();

function createNoiseBuffer(ctx, duration = 1.6) {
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

function createWhiteNoiseBuffer(ctx, duration = 1.6) {
  const length = Math.max(1, Math.floor(ctx.sampleRate * duration));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  return buffer;
}

function createRoomImpulse(ctx, duration, decay, dampAlpha, earlyTaps) {
  const rate = ctx.sampleRate;
  const length = Math.max(1, Math.floor(rate * duration));
  const buf = ctx.createBuffer(2, length, rate);
  for (let ch = 0; ch < 2; ch++) {
    const data = buf.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < length; i++) {
      const t = i / length;
      const env = Math.pow(1 - t, decay);
      const n = (Math.random() * 2 - 1) * env;
      lp = lp * dampAlpha + n * (1 - dampAlpha);
      data[i] = lp * 0.62;
    }
    for (const [ms, amp] of earlyTaps) {
      const idx = Math.floor((ms + (ch === 1 ? 2.3 : 0)) * rate / 1000);
      if (idx > 0 && idx < length) {
        data[idx] += (ch === 0 ? 1 : -0.92) * amp;
        if (idx + 1 < length) data[idx + 1] += amp * 0.45;
      }
    }
  }
  return buf;
}

function getShaperCurve(drive = 3, asym = 0) {
  const key = `${drive}:${asym}`;
  if (SHAPER_CURVES.has(key)) return SHAPER_CURVES.get(key);
  const n = 2048;
  const curve = new Float32Array(n);
  const norm = Math.tanh(drive);
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / (n - 1) - 1;
    curve[i] = Math.tanh((x + asym) * drive) / norm;
  }
  SHAPER_CURVES.set(key, curve);
  return curve;
}

function routeWithReverb(ctx, node, dest, fx, {room = 0, cavern = 0} = {}) {
  node.connect(dest);
  if (room > 0 && fx?.room) {
    const send = ctx.createGain();
    send.gain.value = room;
    node.connect(send);
    send.connect(fx.room);
  }
  if (cavern > 0 && fx?.cavern) {
    const send = ctx.createGain();
    send.gain.value = cavern;
    node.connect(send);
    send.connect(fx.cavern);
  }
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
  filterEndFreq = null,
  filterType = 'lowpass',
  q = 1,
  drive = 0,
  asym = 0,
  room = 0,
  cavern = 0,
  fx = null,
}) {
  const t0 = ctx.currentTime + start;
  const dur = Math.max(0.012, duration);
  const tEnd = t0 + dur;
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(Math.max(20, freq), t0);
  if (endFreq !== null) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), tEnd);
  }

  let chain = osc;
  if (drive > 0 && typeof ctx.createWaveShaper === 'function') {
    const shaper = ctx.createWaveShaper();
    shaper.curve = getShaperCurve(drive, asym);
    shaper.oversample = '2x';
    chain.connect(shaper);
    chain = shaper;
  }
  if (filterFreq) {
    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(Math.max(30, filterFreq), t0);
    if (filterEndFreq !== null) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(30, filterEndFreq), tEnd);
    }
    filter.Q.setValueAtTime(q, t0);
    chain.connect(filter);
    chain = filter;
  }

  const amp = ctx.createGain();
  amp.gain.setValueAtTime(0.0001, t0);
  amp.gain.linearRampToValueAtTime(Math.max(0.0002, gain), t0 + Math.min(attack, dur * 0.45));
  amp.gain.exponentialRampToValueAtTime(0.0001, tEnd);
  chain.connect(amp);
  routeWithReverb(ctx, amp, dest, fx, {room, cavern});
  osc.start(t0);
  osc.stop(tEnd + 0.02);
}

function punchSub(ctx, dest, fx, {
  type = 'sine',
  start = 0,
  fStart = 240,
  fMid = 64,
  fEnd = 34,
  tMid = 0.024,
  duration = 0.14,
  gain = 0.48,
  attack = 0.0015,
  drive = 2.8,
  filterFreq = 460,
  room = 0.16,
  cavern = 0,
}) {
  const t0 = ctx.currentTime + start;
  const dur = Math.max(0.03, duration);
  const tM = t0 + Math.min(tMid, dur * 0.45);
  const tEnd = t0 + dur;

  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(Math.max(20, fStart), t0);
  osc.frequency.exponentialRampToValueAtTime(Math.max(20, fMid), tM);
  osc.frequency.exponentialRampToValueAtTime(Math.max(20, fEnd), tEnd);

  let chain = osc;
  if (drive > 0 && typeof ctx.createWaveShaper === 'function') {
    const shaper = ctx.createWaveShaper();
    shaper.curve = getShaperCurve(drive, 0.04);
    chain.connect(shaper);
    chain = shaper;
  }
  if (filterFreq) {
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(filterFreq, t0);
    filter.frequency.exponentialRampToValueAtTime(Math.max(80, filterFreq * 0.35), tEnd);
    chain.connect(filter);
    chain = filter;
  }

  const amp = ctx.createGain();
  amp.gain.setValueAtTime(0.0001, t0);
  amp.gain.linearRampToValueAtTime(Math.max(0.0002, gain), t0 + attack);
  amp.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain * 0.42), tM + 0.02);
  amp.gain.exponentialRampToValueAtTime(0.0001, tEnd);
  chain.connect(amp);
  routeWithReverb(ctx, amp, dest, fx, {room, cavern});
  osc.start(t0);
  osc.stop(tEnd + 0.02);
}

function fmTone(ctx, dest, fx, {
  carrierType = 'sine',
  modType = 'sine',
  start = 0,
  duration = 0.25,
  freq = 600,
  endFreq = null,
  modFreq = 850,
  modEndFreq = null,
  modIndex = 400,
  modEndIndex = 20,
  gain = 0.22,
  attack = 0.002,
  filterFreq = null,
  filterEndFreq = null,
  filterType = 'lowpass',
  q = 1.2,
  drive = 0,
  room = 0.22,
  cavern = 0,
}) {
  const t0 = ctx.currentTime + start;
  const dur = Math.max(0.018, duration);
  const tEnd = t0 + dur;

  const car = ctx.createOscillator();
  const mod = ctx.createOscillator();
  const modGain = ctx.createGain();

  car.type = carrierType;
  mod.type = modType;
  car.frequency.setValueAtTime(Math.max(20, freq), t0);
  if (endFreq !== null) car.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), tEnd);

  mod.frequency.setValueAtTime(Math.max(1, modFreq), t0);
  if (modEndFreq !== null) mod.frequency.exponentialRampToValueAtTime(Math.max(1, modEndFreq), tEnd);

  modGain.gain.setValueAtTime(Math.max(0.1, modIndex), t0);
  modGain.gain.exponentialRampToValueAtTime(Math.max(0.1, modEndIndex), tEnd);

  mod.connect(modGain);
  modGain.connect(car.frequency);

  let chain = car;
  if (drive > 0 && typeof ctx.createWaveShaper === 'function') {
    const shaper = ctx.createWaveShaper();
    shaper.curve = getShaperCurve(drive, 0.05);
    chain.connect(shaper);
    chain = shaper;
  }
  if (filterFreq) {
    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(Math.max(30, filterFreq), t0);
    if (filterEndFreq !== null) filter.frequency.exponentialRampToValueAtTime(Math.max(30, filterEndFreq), tEnd);
    filter.Q.setValueAtTime(q, t0);
    chain.connect(filter);
    chain = filter;
  }

  const amp = ctx.createGain();
  amp.gain.setValueAtTime(0.0001, t0);
  amp.gain.linearRampToValueAtTime(Math.max(0.0002, gain), t0 + Math.min(attack, dur * 0.4));
  amp.gain.exponentialRampToValueAtTime(0.0001, tEnd);

  chain.connect(amp);
  routeWithReverb(ctx, amp, dest, fx, {room, cavern});
  mod.start(t0);
  car.start(t0);
  mod.stop(tEnd + 0.02);
  car.stop(tEnd + 0.02);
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
  drive = 0,
  reverse = false,
  room = 0,
  cavern = 0,
  fx = null,
}) {
  const t0 = ctx.currentTime + start;
  const dur = Math.max(0.01, duration);
  const tEnd = t0 + dur;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;
  const offset = Math.random() * Math.max(0.01, noiseBuffer.duration - dur - 0.03);

  const filter = ctx.createBiquadFilter();
  filter.type = filterType;
  filter.frequency.setValueAtTime(Math.max(40, freq), t0);
  if (endFreq !== null) {
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), tEnd);
  }
  filter.Q.setValueAtTime(q, t0);

  let chain = filter;
  src.connect(filter);
  if (drive > 0 && typeof ctx.createWaveShaper === 'function') {
    const shaper = ctx.createWaveShaper();
    shaper.curve = getShaperCurve(drive, 0.02);
    chain.connect(shaper);
    chain = shaper;
  }

  const amp = ctx.createGain();
  if (reverse) {
    amp.gain.setValueAtTime(0.0005, t0);
    amp.gain.exponentialRampToValueAtTime(Math.max(0.001, gain), Math.max(t0 + 0.004, tEnd - 0.006));
    amp.gain.linearRampToValueAtTime(0.0001, tEnd);
  } else {
    amp.gain.setValueAtTime(0.0001, t0);
    amp.gain.linearRampToValueAtTime(Math.max(0.0002, gain), t0 + Math.min(attack, dur * 0.45));
    amp.gain.exponentialRampToValueAtTime(0.0001, tEnd);
  }

  chain.connect(amp);
  routeWithReverb(ctx, amp, dest, fx, {room, cavern});
  src.start(t0, offset, dur + 0.02);
  src.stop(tEnd + 0.02);
}

function coinClink(ctx, dest, start, baseFreq = 2900, gain = 0.14) {
  const f = jitter(baseFreq, 0.035);
  tone(ctx, dest, {type: 'sine', start, duration: 0.24, freq: f, gain, attack: 0.002});
  tone(ctx, dest, {type: 'sine', start, duration: 0.19, freq: f * 1.49, gain: gain * 0.72, attack: 0.002});
  tone(ctx, dest, {type: 'triangle', start, duration: 0.12, freq: f * 2.13, gain: gain * 0.35, attack: 0.002});
}

// 고양이 울음. 톱니파 성대음을 두 포먼트(입 모양)로 걸러 ‘이→아→우’ 모음 이동을 만든다.
// 곡선은 [길이 비율, 값] 점들이다. 열 가지 울음 가운데 하나를 고른다.
export const MEOW_VARIANTS = [
  {name: '냐옹', dur: 0.52, pitch: [[0, 560], [0.3, 760], [1, 470]], f1: [[0, 420], [0.35, 980], [1, 420]], f2: [[0, 2300], [0.4, 1600], [1, 850]]},
  {name: '냥', dur: 0.22, pitch: [[0, 700], [0.4, 860], [1, 640]], f1: [[0, 500], [0.5, 950], [1, 600]], f2: [[0, 2400], [1, 1500]]},
  {name: '아기 냐', dur: 0.34, pitch: [[0, 900], [0.35, 1180], [1, 880]], f1: [[0, 550], [0.4, 1100], [1, 700]], f2: [[0, 2700], [1, 1800]], gain: 0.26},
  {name: '냐아아옹', dur: 0.95, pitch: [[0, 520], [0.18, 700], [0.55, 640], [1, 400]], f1: [[0, 400], [0.25, 950], [0.7, 850], [1, 380]], f2: [[0, 2200], [0.3, 1700], [0.7, 1400], [1, 800]], vibrato: 0.035},
  {name: '냥?', dur: 0.38, pitch: [[0, 560], [0.5, 600], [1, 860]], f1: [[0, 450], [0.5, 900], [1, 700]], f2: [[0, 2100], [0.5, 1500], [1, 2000]]},
  {name: '브르릇', dur: 0.36, pitch: [[0, 420], [0.6, 620], [1, 560]], f1: [[0, 380], [1, 700]], f2: [[0, 1500], [1, 1900]], trill: 26, breath: 0.015, gain: 0.24},
  {name: '므엉', dur: 0.6, pitch: [[0, 300], [0.3, 380], [1, 240]], f1: [[0, 380], [0.4, 720], [1, 350]], f2: [[0, 1500], [0.4, 1100], [1, 700]], gain: 0.36},
  {name: '냥냥', dur: 0.2, pitch: [[0, 680], [0.4, 820], [1, 620]], f1: [[0, 480], [0.5, 900], [1, 560]], f2: [[0, 2300], [1, 1400]], repeat: 0.27},
  {name: '골골 냐', dur: 0.42, pitch: [[0, 600], [0.3, 780], [1, 520]], f1: [[0, 450], [0.4, 950], [1, 480]], f2: [[0, 2200], [0.4, 1600], [1, 900]], purr: 0.6},
  {name: '하품 냐아', dur: 0.75, pitch: [[0, 820], [0.25, 700], [1, 330]], f1: [[0, 650], [0.3, 1100], [1, 420]], f2: [[0, 1900], [0.5, 1300], [1, 700]], breath: 0.035, gain: 0.24},
];

function curve(param, t0, dur, points, scale = 1) {
  param.setValueAtTime(Math.max(20, points[0][1] * scale), t0);
  for (const [at, value] of points.slice(1)) param.linearRampToValueAtTime(Math.max(20, value * scale), t0 + at * dur);
}

function meowVoice(ctx, dest, fx, noiseBuffer, v, start, scale) {
  const t0 = ctx.currentTime + start;
  const dur = v.dur * jitter(1, 0.08);
  const tEnd = t0 + dur;
  const osc = ctx.createOscillator();
  osc.type = 'sawtooth';
  curve(osc.frequency, t0, dur, v.pitch, scale);
  // 떨림: 짧은 간격으로 음높이를 조금씩 흔든다.
  if (v.vibrato || v.trill) {
    const rate = v.trill || 6, depth = v.trill ? 0.07 : v.vibrato;
    const steps = Math.floor(dur * rate * 2);
    for (let k = 1; k < steps; k++) {
      const at = t0 + (k / (rate * 2));
      if (at >= tEnd) break;
      const base = v.pitch.reduce((acc, [p, f]) => (p * dur <= at - t0 ? f : acc), v.pitch[0][1]);
      osc.frequency.linearRampToValueAtTime(Math.max(20, base * scale * (1 + (k % 2 ? depth : -depth))), at);
    }
  }
  const amp = ctx.createGain();
  const gain = (v.gain ?? 0.3) * jitter(1, 0.1);
  amp.gain.setValueAtTime(0.0001, t0);
  amp.gain.linearRampToValueAtTime(gain, t0 + Math.min(0.05, dur * 0.2));
  if (v.purr) {
    // 골골: 앞부분에 빠른 음량 떨림을 깐다.
    for (let k = 0; k < 8; k++) {
      const at = t0 + 0.05 + k * 0.035;
      amp.gain.linearRampToValueAtTime(gain * (k % 2 ? 1 : 1 - v.purr), at);
    }
  }
  amp.gain.linearRampToValueAtTime(gain * 0.85, t0 + dur * 0.7);
  amp.gain.exponentialRampToValueAtTime(0.0001, tEnd);
  const mix = ctx.createGain();
  mix.gain.value = 1;
  for (const [points, q, level] of [[v.f1, 5, 1], [v.f2, 7, 0.55]]) {
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    curve(band.frequency, t0, dur, points, Math.sqrt(scale));
    band.Q.setValueAtTime(q, t0);
    const lvl = ctx.createGain();
    lvl.gain.value = level;
    osc.connect(band);
    band.connect(lvl);
    lvl.connect(mix);
  }
  const soften = ctx.createBiquadFilter();
  soften.type = 'lowpass';
  soften.frequency.setValueAtTime(4200, t0);
  soften.Q.setValueAtTime(0.7, t0);
  mix.connect(soften);
  soften.connect(amp);
  routeWithReverb(ctx, amp, dest, fx, {room: 0.12});
  osc.start(t0);
  osc.stop(tEnd + 0.03);
  if (v.breath) {
    noiseBurst(ctx, dest, noiseBuffer, {start, duration: dur, gain: v.breath, attack: 0.04, freq: 3200, q: 0.9, room: 0.05, fx});
  }
}

function meow(ctx, dest, fx, noiseBuffer, {variant} = {}) {
  const index = Number.isInteger(variant) && variant >= 0 && variant < MEOW_VARIANTS.length
    ? variant : Math.floor(Math.random() * MEOW_VARIANTS.length);
  const v = MEOW_VARIANTS[index];
  const scale = jitter(1, 0.07);
  meowVoice(ctx, dest, fx, noiseBuffer, v, 0, scale);
  if (v.repeat) meowVoice(ctx, dest, fx, noiseBuffer, v, v.repeat, scale * 1.06);
  return index;
}

// 강아지 소리. 같은 성대음·포먼트 틀에 짧고 센 시작, 떨어지는 음높이, 숨소리를 더한다. 열 가지 가운데 하나를 고른다.
export const BARK_VARIANTS = [
  {name: '멍', dur: 0.16, pitch: [[0, 520], [0.25, 640], [1, 330]], f1: [[0, 700], [0.3, 1150], [1, 520]], f2: [[0, 1700], [1, 1100]], breath: 0.05, gain: 0.34},
  {name: '멍멍', dur: 0.13, pitch: [[0, 560], [0.3, 680], [1, 360]], f1: [[0, 720], [0.3, 1150], [1, 540]], f2: [[0, 1800], [1, 1150]], breath: 0.045, gain: 0.32, times: 2, gap: 0.2},
  {name: '왈', dur: 0.11, pitch: [[0, 820], [0.3, 980], [1, 600]], f1: [[0, 800], [0.4, 1300], [1, 700]], f2: [[0, 2300], [1, 1500]], breath: 0.04, gain: 0.28},
  {name: '컹', dur: 0.22, pitch: [[0, 280], [0.2, 340], [1, 190]], f1: [[0, 520], [0.3, 820], [1, 400]], f2: [[0, 1300], [1, 900]], breath: 0.06, gain: 0.38},
  {name: '왕왕', dur: 0.09, pitch: [[0, 900], [0.3, 1080], [1, 720]], f1: [[0, 850], [0.4, 1350], [1, 760]], f2: [[0, 2400], [1, 1700]], breath: 0.035, gain: 0.26, times: 2, gap: 0.15},
  {name: '낑', dur: 0.32, pitch: [[0, 900], [0.4, 1250], [1, 980]], f1: [[0, 600], [1, 900]], f2: [[0, 2400], [1, 2100]], gain: 0.2},
  {name: '으르릉 멍', dur: 0.4, pitch: [[0, 140], [0.7, 170], [1, 150]], f1: [[0, 380], [1, 520]], f2: [[0, 1000], [1, 1100]], trill: 30, breath: 0.04, gain: 0.3, then: 0},
  {name: '아우우', dur: 0.95, pitch: [[0, 480], [0.3, 700], [0.8, 650], [1, 520]], f1: [[0, 500], [0.3, 800], [1, 450]], f2: [[0, 1200], [1, 900]], vibrato: 0.03, gain: 0.24},
  {name: '멍멍멍', dur: 0.12, pitch: [[0, 600], [0.3, 720], [1, 400]], f1: [[0, 740], [0.3, 1200], [1, 560]], f2: [[0, 1900], [1, 1200]], breath: 0.045, gain: 0.3, times: 3, gap: 0.17},
  {name: '헥헥', dur: 0.09, pitch: [[0, 300], [1, 280]], f1: [[0, 1200], [1, 1000]], f2: [[0, 2600], [1, 2400]], breath: 0.09, gain: 0.03, times: 4, gap: 0.13},
];

function bark(ctx, dest, fx, noiseBuffer, {variant} = {}) {
  const index = Number.isInteger(variant) && variant >= 0 && variant < BARK_VARIANTS.length
    ? variant : Math.floor(Math.random() * BARK_VARIANTS.length);
  const v = BARK_VARIANTS[index];
  const scale = jitter(1, 0.06);
  for (let k = 0; k < (v.times || 1); k++) meowVoice(ctx, dest, fx, noiseBuffer, v, k * (v.gap || 0), scale * (1 + k * 0.03));
  // 으르릉 뒤에는 짧게 한 번 짖는다.
  if (v.then !== undefined) meowVoice(ctx, dest, fx, noiseBuffer, BARK_VARIANTS[v.then], v.dur + 0.08, scale);
  return index;
}

function synthesize(ctx, dest, fx, id, options = {}) {
  const noiseBuffer = fx.pinkNoise;
  const whiteNoise = fx.whiteNoise;
  switch (id) {
    case 'meow': {
      meow(ctx, dest, fx, noiseBuffer, options);
      return;
    }
    case 'bark': {
      bark(ctx, dest, fx, noiseBuffer, options);
      return;
    }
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
      // Option A: Grounded stone-hall monster snarl (normal) / colossal bronze war-gong & cavern beast roar (boss).
      const isBoss = Boolean(options.boss);
      if (isBoss) {
        punchSub(ctx, dest, fx, {start: 0.0, fStart: 92, fMid: 42, fEnd: 23, tMid: 0.045, duration: 0.42, gain: 0.56, drive: 3.2, filterFreq: 260, cavern: 0.55});
        noiseBurst(ctx, dest, noiseBuffer, {start: 0.0, duration: 0.18, gain: 0.34, attack: 0.004, freq: 520, endFreq: 140, q: 1.0, drive: 2.8, cavern: 0.48, fx});
        fmTone(ctx, dest, fx, {
          carrierType: 'sine', modType: 'sine', start: 0.015, duration: 1.18,
          freq: 98, endFreq: 95, modFreq: 138.6, modEndFreq: 136,
          modIndex: 210, modEndIndex: 18, gain: 0.26, attack: 0.004,
          filterFreq: 1650, filterEndFreq: 420, drive: 1.8, cavern: 0.72,
        });
        fmTone(ctx, dest, fx, {
          carrierType: 'triangle', modType: 'sine', start: 0.018, duration: 0.92,
          freq: 233.08, endFreq: 228, modFreq: 369.99, modEndFreq: 362,
          modIndex: 310, modEndIndex: 25, gain: 0.15, attack: 0.003,
          filterFreq: 2100, filterEndFreq: 620, cavern: 0.65,
        });
        fmTone(ctx, dest, fx, {
          carrierType: 'sawtooth', modType: 'sine', start: 0.13, duration: 0.86,
          freq: 58, endFreq: 38, modFreq: 22, modEndFreq: 15,
          modIndex: 38, modEndIndex: 16, gain: 0.30, attack: 0.055,
          filterType: 'bandpass', filterFreq: 210, filterEndFreq: 560, q: 2.3, drive: 4.2, cavern: 0.65,
        });
        fmTone(ctx, dest, fx, {
          carrierType: 'sawtooth', modType: 'sawtooth', start: 0.16, duration: 0.74,
          freq: 116.54, endFreq: 82.41, modFreq: 25, modEndFreq: 18,
          modIndex: 60, modEndIndex: 22, gain: 0.18, attack: 0.06,
          filterType: 'bandpass', filterFreq: 680, filterEndFreq: 310, q: 2.5, drive: 3.4, cavern: 0.60,
        });
        noiseBurst(ctx, dest, whiteNoise, {start: 0.15, duration: 0.68, gain: 0.26, attack: 0.07, freq: 880, endFreq: 340, q: 1.9, drive: 2.6, cavern: 0.58, fx});
        punchSub(ctx, dest, fx, {start: 0.29, fStart: 78, fMid: 38, fEnd: 24, tMid: 0.04, duration: 0.34, gain: 0.46, drive: 2.8, filterFreq: 220, cavern: 0.45});
        return;
      }
      punchSub(ctx, dest, fx, {start: 0.0, fStart: 120, fMid: 52, fEnd: 32, tMid: 0.032, duration: 0.22, gain: 0.44, drive: 2.5, filterFreq: 320, room: 0.32});
      noiseBurst(ctx, dest, noiseBuffer, {start: 0.0, duration: 0.085, gain: 0.28, attack: 0.003, freq: 880, endFreq: 260, q: 1.1, drive: 2.2, room: 0.25, fx});
      fmTone(ctx, dest, fx, {
        carrierType: 'sawtooth', modType: 'sine', start: 0.035, duration: 0.44,
        freq: jitter(74, 0.04), endFreq: 49, modFreq: 27, modEndFreq: 19,
        modIndex: 42, modEndIndex: 18, gain: 0.28, attack: 0.03,
        filterType: 'bandpass', filterFreq: 290, filterEndFreq: 680, q: 2.6, drive: 3.6, room: 0.38,
      });
      fmTone(ctx, dest, fx, {
        carrierType: 'sawtooth', modType: 'triangle', start: 0.055, duration: 0.38,
        freq: jitter(148, 0.04), endFreq: 96, modFreq: 31, modEndFreq: 22,
        modIndex: 55, modEndIndex: 20, gain: 0.16, attack: 0.035,
        filterType: 'bandpass', filterFreq: 740, filterEndFreq: 410, q: 3.1, drive: 3.0, room: 0.35,
      });
      noiseBurst(ctx, dest, whiteNoise, {start: 0.05, duration: 0.34, gain: 0.22, attack: 0.045, freq: 1150, endFreq: 520, q: 2.4, drive: 2.4, room: 0.35, fx});
      tone(ctx, dest, {type: 'sawtooth', start: 0.08, duration: 0.48, freq: 110, endFreq: 103.83, gain: 0.11, attack: 0.05, filterFreq: 380, filterEndFreq: 220, room: 0.32, fx});
      return;
    }
    case 'hitMelee': {
      // Option B: Whip-fast blade slice -> crisp hit-stop crack + tight chest kick + singing steel sheen.
      noiseBurst(ctx, dest, whiteNoise, {start: 0.0, duration: 0.038, gain: 0.28, attack: 0.004, filterType: 'bandpass', freq: jitter(1050, 0.06), endFreq: 4100, q: 2.1, room: 0.14, fx});
      noiseBurst(ctx, dest, whiteNoise, {start: 0.034, duration: 0.018, gain: 0.48, attack: 0.001, filterType: 'highpass', freq: 2400, q: 0.8, drive: 3.6, room: 0.22, fx});
      noiseBurst(ctx, dest, noiseBuffer, {start: 0.036, duration: 0.072, gain: 0.36, attack: 0.001, filterType: 'bandpass', freq: jitter(2100, 0.08), endFreq: 640, q: 1.3, drive: 3.2, room: 0.24, fx});
      punchSub(ctx, dest, fx, {start: 0.034, fStart: jitter(320, 0.04), fMid: 76, fEnd: 42, tMid: 0.018, duration: 0.115, gain: 0.52, drive: 3.2, filterFreq: 640, room: 0.20});
      fmTone(ctx, dest, fx, {
        carrierType: 'sine', modType: 'sine', start: 0.036, duration: 0.15,
        freq: jitter(2480, 0.03), endFreq: 2340, modFreq: 3720,
        modIndex: 460, modEndIndex: 20, gain: 0.14, attack: 0.001, room: 0.34,
      });
      tone(ctx, dest, {type: 'sine', start: 0.038, duration: 0.11, freq: 3720, gain: 0.065, attack: 0.001, room: 0.30, fx});
      return;
    }
    case 'hitPrecision': {
      // Option B: Instant razor flash -> weak-point critical snap + bright crystalline glint.
      noiseBurst(ctx, dest, whiteNoise, {start: 0.0, duration: 0.026, gain: 0.28, attack: 0.001, filterType: 'bandpass', freq: 2600, endFreq: 6400, q: 2.4, room: 0.16, fx});
      noiseBurst(ctx, dest, whiteNoise, {start: 0.026, duration: 0.014, gain: 0.48, attack: 0.001, filterType: 'highpass', freq: 3800, q: 1.0, drive: 3.4, room: 0.22, fx});
      punchSub(ctx, dest, fx, {start: 0.026, fStart: 340, fMid: 82, fEnd: 46, tMid: 0.016, duration: 0.088, gain: 0.42, drive: 3.0, filterFreq: 780, room: 0.18});
      tone(ctx, dest, {type: 'sine', start: 0.028, duration: 0.15, freq: jitter(2637.02, 0.02), gain: 0.15, attack: 0.001, room: 0.36, fx});
      tone(ctx, dest, {type: 'sine', start: 0.044, duration: 0.18, freq: jitter(3951.07, 0.02), gain: 0.13, attack: 0.001, room: 0.40, fx});
      tone(ctx, dest, {type: 'triangle', start: 0.044, duration: 0.12, freq: 5274.04, gain: 0.055, attack: 0.001, room: 0.36, fx});
      return;
    }
    case 'hitArcane': {
      // Option A: Aether vacuum pull -> overdriven bass detonation + plasma micro-sparks + eldritch bell resonance.
      noiseBurst(ctx, dest, noiseBuffer, {start: 0.0, duration: 0.068, gain: 0.24, attack: 0.01, freq: 320, endFreq: 2600, q: 1.8, reverse: true, room: 0.20, fx});
      fmTone(ctx, dest, fx, {
        carrierType: 'sine', modType: 'triangle', start: 0.0, duration: 0.068,
        freq: 240, endFreq: 720, modFreq: 360, modEndFreq: 1080,
        modIndex: 180, modEndIndex: 420, gain: 0.19, attack: 0.01, room: 0.18,
      });
      punchSub(ctx, dest, fx, {start: 0.064, fStart: 220, fMid: 58, fEnd: 30, tMid: 0.028, duration: 0.22, gain: 0.50, drive: 3.6, filterFreq: 540, room: 0.32, cavern: 0.22});
      [0, 0.022, 0.048, 0.082].forEach((dt, i) => {
        noiseBurst(ctx, dest, whiteNoise, {
          start: 0.064 + dt, duration: 0.022, gain: 0.32 - i * 0.055, attack: 0.001,
          filterType: 'bandpass', freq: jitter(3400 - i * 450, 0.12), endFreq: 1400, q: 2.2, drive: 3.2, room: 0.34, fx,
        });
      });
      fmTone(ctx, dest, fx, {
        carrierType: 'sine', modType: 'sine', start: 0.068, duration: 0.34,
        freq: 587.33, endFreq: 576, modFreq: 880, modIndex: 320, modEndIndex: 18,
        gain: 0.16, attack: 0.003, room: 0.45, cavern: 0.25,
      });
      tone(ctx, dest, {type: 'sine', start: 0.08, duration: 0.30, freq: 1396.91, gain: 0.095, attack: 0.005, room: 0.45, fx});
      return;
    }
    case 'playerHit': {
      // Option A: Concussive chest/armor impact + crushed leather/bone crunch + damped metal plate dent.
      punchSub(ctx, dest, fx, {start: 0.0, fStart: jitter(165, 0.05), fMid: 52, fEnd: 26, tMid: 0.026, duration: 0.19, gain: 0.58, drive: 3.8, filterFreq: 380, room: 0.28});
      noiseBurst(ctx, dest, whiteNoise, {start: 0.0, duration: 0.018, gain: 0.40, attack: 0.001, filterType: 'bandpass', freq: 1850, endFreq: 680, q: 1.1, drive: 4.0, room: 0.22, fx});
      noiseBurst(ctx, dest, noiseBuffer, {start: 0.003, duration: 0.135, gain: 0.42, attack: 0.002, filterType: 'bandpass', freq: jitter(580, 0.08), endFreq: 130, q: 1.25, drive: 4.5, room: 0.30, fx});
      fmTone(ctx, dest, fx, {
        carrierType: 'triangle', modType: 'sine', start: 0.004, duration: 0.095,
        freq: jitter(520, 0.05), endFreq: 360, modFreq: 815, modEndFreq: 610,
        modIndex: 420, modEndIndex: 45, gain: 0.20, attack: 0.001,
        filterType: 'lowpass', filterFreq: 1650, filterEndFreq: 480, drive: 2.6, room: 0.26,
      });
      tone(ctx, dest, {type: 'sine', start: 0.015, duration: 0.22, freq: 72, endFreq: 30, gain: 0.24, attack: 0.008, filterFreq: 190, room: 0.25, fx});
      return;
    }
    case 'enemyAmbush': {
      // Option A: Rushing shadow wind + jagged claw/blade scrape + predator hiss lunge.
      noiseBurst(ctx, dest, noiseBuffer, {start: 0.0, duration: 0.095, gain: 0.30, attack: 0.01, freq: 340, endFreq: 2700, q: 1.6, reverse: true, room: 0.28, fx});
      fmTone(ctx, dest, fx, {
        carrierType: 'sawtooth', modType: 'square', start: 0.025, duration: 0.125,
        freq: 1450, endFreq: 3100, modFreq: 390, modEndFreq: 640,
        modIndex: 680, modEndIndex: 190, gain: 0.18, attack: 0.005,
        filterType: 'bandpass', filterFreq: 2900, filterEndFreq: 4400, q: 2.2, drive: 2.5, room: 0.32,
      });
      noiseBurst(ctx, dest, whiteNoise, {start: 0.06, duration: 0.11, gain: 0.28, attack: 0.004, freq: 1850, endFreq: 520, q: 1.9, drive: 3.2, room: 0.25, fx});
      punchSub(ctx, dest, fx, {start: 0.07, fStart: 130, fMid: 58, fEnd: 36, tMid: 0.024, duration: 0.11, gain: 0.36, drive: 2.4, filterFreq: 340, room: 0.22});
      return;
    }
    case 'enemyDefeat': {
      // Option B: Crisp finishing shatter-boom + triumphant tactical brass & celesta victory fanfare.
      punchSub(ctx, dest, fx, {start: 0.0, fStart: 155, fMid: 52, fEnd: 34, tMid: 0.026, duration: 0.17, gain: 0.46, drive: 2.8, filterFreq: 420, room: 0.34});
      noiseBurst(ctx, dest, whiteNoise, {start: 0.0, duration: 0.10, gain: 0.32, attack: 0.001, freq: 3400, endFreq: 950, q: 1.4, drive: 2.2, room: 0.38, fx});
      const notes = [587.33, 739.99, 880, 1174.66];
      notes.forEach((freq, idx) => {
        const start = 0.068 + idx * 0.056;
        const last = idx === 3;
        tone(ctx, dest, {type: 'sine', start, duration: last ? 0.56 : 0.28, freq, gain: last ? 0.20 : 0.14, attack: 0.004, room: 0.44, cavern: last ? 0.24 : 0.10, fx});
        tone(ctx, dest, {type: 'sawtooth', start, duration: last ? 0.48 : 0.22, freq: freq * 0.5, gain: last ? 0.08 : 0.055, attack: 0.008, filterFreq: 1200, room: 0.34, fx});
        if (last) {
          tone(ctx, dest, {type: 'triangle', start: start + 0.01, duration: 0.46, freq: freq * 2, gain: 0.06, attack: 0.005, room: 0.48, fx});
        }
      });
      return;
    }
    case 'combatGuard': {
      // Option A: Heavy iron shield/parry clang (or tactile leather-scabbard steel draw on weapon swap).
      const swap = Boolean(options.swap);
      if (swap) {
        noiseBurst(ctx, dest, noiseBuffer, {start: 0.0, duration: 0.075, gain: 0.24, attack: 0.008, freq: 950, endFreq: 2900, q: 1.8, room: 0.18, fx});
        noiseBurst(ctx, dest, whiteNoise, {start: 0.025, duration: 0.095, gain: 0.22, attack: 0.006, filterType: 'bandpass', freq: 2600, endFreq: 5200, q: 3.4, room: 0.28, fx});
        fmTone(ctx, dest, fx, {
          carrierType: 'sine', modType: 'sine', start: 0.032, duration: 0.16,
          freq: 2150, endFreq: 2480, modFreq: 3120, modIndex: 420, modEndIndex: 25,
          gain: 0.12, attack: 0.004, filterType: 'highpass', filterFreq: 1600, room: 0.32,
        });
        punchSub(ctx, dest, fx, {start: 0.0, fStart: 240, fMid: 110, fEnd: 68, tMid: 0.015, duration: 0.045, gain: 0.22, drive: 1.8, filterFreq: 680, room: 0.10});
        return;
      }
      noiseBurst(ctx, dest, whiteNoise, {start: 0.0, duration: 0.018, gain: 0.42, attack: 0.001, filterType: 'bandpass', freq: 3400, endFreq: 1600, q: 1.5, drive: 3.2, room: 0.26, fx});
      punchSub(ctx, dest, fx, {start: 0.0, fStart: 210, fMid: 78, fEnd: 48, tMid: 0.02, duration: 0.10, gain: 0.38, drive: 2.4, filterFreq: 520, room: 0.22});
      fmTone(ctx, dest, fx, {
        carrierType: 'sine', modType: 'sine', start: 0.002, duration: 0.34,
        freq: jitter(780, 0.03), endFreq: 760, modFreq: 1192, modEndFreq: 1170,
        modIndex: 820, modEndIndex: 28, gain: 0.24, attack: 0.001,
        filterType: 'bandpass', filterFreq: 1550, filterEndFreq: 980, q: 1.1, drive: 2.0, room: 0.44,
      });
      fmTone(ctx, dest, fx, {
        carrierType: 'sine', modType: 'sine', start: 0.004, duration: 0.24,
        freq: 1680, modFreq: 2890, modIndex: 520, modEndIndex: 18,
        gain: 0.14, attack: 0.001, room: 0.40,
      });
      return;
    }
    case 'combatHeal': {
      // Option A: Warm hearth-breath balm + plucked acoustic harp & glass bowl chord.
      noiseBurst(ctx, dest, noiseBuffer, {start: 0.0, duration: 0.24, gain: 0.13, attack: 0.055, freq: 420, endFreq: 1180, q: 1.2, room: 0.35, fx});
      tone(ctx, dest, {type: 'sine', start: 0.02, duration: 0.52, freq: 261.63, gain: 0.12, attack: 0.05, room: 0.42, fx});
      const notes = [523.25, 659.25, 783.99, 987.77, 1046.5];
      notes.forEach((freq, idx) => {
        const start = 0.03 + idx * 0.062;
        tone(ctx, dest, {type: 'triangle', start, duration: 0.44, freq, gain: 0.13, attack: 0.005, filterFreq: 2400, filterEndFreq: 950, room: 0.46, fx});
        tone(ctx, dest, {type: 'sine', start, duration: 0.48, freq: freq * 1.003, gain: 0.08, attack: 0.008, room: 0.46, fx});
      });
      return;
    }
    case 'combatSkill': {
      // Option A: Focused kinetic aura release (or vacuum-pull bronze-steel choir detonation on awakening).
      const awakening = Boolean(options.awakening);
      const mode = options.mode || 'standard';
      if (awakening) {
        noiseBurst(ctx, dest, noiseBuffer, {start: 0.0, duration: 0.125, gain: 0.30, attack: 0.015, freq: 240, endFreq: 2800, q: 1.6, reverse: true, cavern: 0.35, fx});
        tone(ctx, dest, {type: 'sine', start: 0.0, duration: 0.12, freq: 180, endFreq: 520, gain: 0.16, attack: 0.02, cavern: 0.25, fx});
        punchSub(ctx, dest, fx, {start: 0.12, fStart: 105, fMid: 44, fEnd: 25, tMid: 0.04, duration: 0.44, gain: 0.58, drive: 3.6, filterFreq: 320, cavern: 0.65});
        noiseBurst(ctx, dest, whiteNoise, {start: 0.12, duration: 0.16, gain: 0.36, attack: 0.002, freq: 2800, endFreq: 540, q: 1.2, drive: 3.4, cavern: 0.55, fx});
        [293.66, 440, 587.33, 880, 1174.66].forEach((freq, idx) => {
          fmTone(ctx, dest, fx, {
            carrierType: idx < 2 ? 'sawtooth' : 'sine', modType: 'sine',
            start: 0.125 + idx * 0.022, duration: 0.72,
            freq, modFreq: freq * 1.5, modIndex: idx < 2 ? 90 : 220, modEndIndex: 10,
            gain: idx < 2 ? 0.11 : 0.13, attack: 0.012,
            filterFreq: idx < 2 ? 1200 : 3200, filterEndFreq: 680, cavern: 0.65,
          });
        });
        return;
      }
      noiseBurst(ctx, dest, noiseBuffer, {start: 0.0, duration: 0.062, gain: 0.24, attack: 0.01, freq: 380, endFreq: 2300, q: 1.5, reverse: true, room: 0.18, fx});
      punchSub(ctx, dest, fx, {start: 0.055, fStart: 220, fMid: 66, fEnd: 38, tMid: 0.022, duration: 0.14, gain: mode === 'trait' ? 0.52 : 0.44, drive: 3.0, filterFreq: 480, room: 0.28});
      noiseBurst(ctx, dest, whiteNoise, {start: 0.055, duration: 0.09, gain: 0.32, attack: 0.002, freq: 2500, endFreq: 680, q: 1.4, drive: 2.8, room: 0.32, fx});
      fmTone(ctx, dest, fx, {
        carrierType: 'sine', modType: 'sine', start: 0.058, duration: 0.28,
        freq: 783.99, modFreq: 1174.66, modIndex: 360, modEndIndex: 14,
        gain: 0.18, attack: 0.002, room: 0.42,
      });
      tone(ctx, dest, {type: 'sine', start: 0.075, duration: 0.26, freq: 1567.98, gain: mode === 'ability' ? 0.14 : 0.10, attack: 0.004, room: 0.40, fx});
      if (mode === 'ability') {
        tone(ctx, dest, {type: 'sine', start: 0.092, duration: 0.30, freq: 2349.32, gain: 0.08, attack: 0.006, room: 0.46, fx});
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
  let fx = null;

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
      let room = null;
      let cavern = null;
      if (typeof ctx.createConvolver === 'function') {
        room = ctx.createConvolver();
        room.buffer = createRoomImpulse(ctx, 0.38, 3.6, 0.76, [[7, 0.42], [15, 0.30], [26, 0.22], [39, 0.14]]);
        const roomRet = ctx.createGain();
        roomRet.gain.value = 0.55;
        room.connect(roomRet);
        roomRet.connect(master);

        cavern = ctx.createConvolver();
        cavern.buffer = createRoomImpulse(ctx, 1.35, 2.5, 0.84, [[16, 0.45], [34, 0.33], [58, 0.25], [91, 0.18]]);
        const cavernRet = ctx.createGain();
        cavernRet.gain.value = 0.62;
        cavern.connect(cavernRet);
        cavernRet.connect(master);
      }
      fx = {
        pinkNoise: createNoiseBuffer(ctx, 1.6),
        whiteNoise: createWhiteNoiseBuffer(ctx, 1.6),
        room,
        cavern,
      };
      return ctx;
    } catch {
      ctx = null;
      master = null;
      fx = null;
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
    if (!audio || !master || !fx) return false;
    const trigger = () => {
      try {
        syncGain();
        synthesize(audio, master, fx, id, options);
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
