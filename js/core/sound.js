// PREPSPHERE Sound Effects (Web Audio API) & Optional Read Aloud (Web Speech API)
// - Sound effects are subtle, respectful, and disabled in Exam Mode or if turned off.
// - Read Aloud is OFF by default and NEVER speaks automatically over screen readers.

import { getState } from './storage.js';

let audioCtx = null;

function getAudioContext() {
  if (!audioCtx && (window.AudioContext || window.webkitAudioContext)) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    audioCtx = new Ctx();
  }
  return audioCtx;
}

export function playTone(type) {
  const { settings } = getState();
  if (!settings.soundEffects || settings.mode === 'exam') return;

  if (settings.vibration && navigator.vibrate) {
    if (type === 'correct') navigator.vibrate(25);
    else if (type === 'wrong') navigator.vibrate([30, 40, 30]);
  }

  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') ctx.resume();

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    if (type === 'correct') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(523.25, now);      // C5
      osc.frequency.setValueAtTime(659.25, now + 0.08); // E5
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      osc.start(now);
      osc.stop(now + 0.25);
    } else if (type === 'wrong') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(280, now);
      osc.frequency.setValueAtTime(220, now + 0.1);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      osc.start(now);
      osc.stop(now + 0.26);
    } else if (type === 'complete') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(523.25, now);
      osc.frequency.setValueAtTime(659.25, now + 0.09);
      osc.frequency.setValueAtTime(783.99, now + 0.18);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
      osc.start(now);
      osc.stop(now + 0.4);
    } else {
      // subtle click
      osc.type = 'sine';
      osc.frequency.setValueAtTime(440, now);
      gain.gain.setValueAtTime(0.03, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
      osc.start(now);
      osc.stop(now + 0.06);
    }
  } catch {
    // Audio playback is strictly optional
  }
}

/**
 * Optional Read Aloud using device TTS voices (only when user explicitly clicks Read Aloud).
 * Checks Malayalam voice availability and informs user if unavailable.
 */
export function speakText(text, langCode = 'en', onStatus) {
  if (!('speechSynthesis' in window)) {
    onStatus?.('Speech synthesis is not supported by this browser.');
    return false;
  }
  stopSpeaking();
  const voices = window.speechSynthesis.getVoices();
  const targetPrefix = langCode === 'ml' ? 'ml' : 'en';
  const match = voices.find((v) => v.lang.toLowerCase().startsWith(targetPrefix));

  if (langCode === 'ml' && !match) {
    onStatus?.('No Malayalam voice is installed on this device. Please install a Malayalam TTS voice in your device settings, or use your screen reader.');
    return false;
  }

  const utter = new SpeechSynthesisUtterance(text);
  utter.lang = match ? match.lang : (langCode === 'ml' ? 'ml-IN' : 'en-IN');
  if (match) utter.voice = match;
  utter.rate = 0.98;
  utter.onend = () => onStatus?.('ended');
  utter.onerror = () => onStatus?.('ended');
  window.speechSynthesis.speak(utter);
  onStatus?.('speaking');
  return true;
}

export function stopSpeaking() {
  if ('speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}
