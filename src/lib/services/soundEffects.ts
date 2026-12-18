"use client";

/**
 * Web Audio API sound effects — zero external MP3 dependencies.
 * Subtle, warm tones tailored for an older user who relies on audio feedback.
 */
class SoundEffectsService {
  private ctx: AudioContext | null = null;

  private getContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    try {
      if (!this.ctx) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext })
            .webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === "suspended") {
        void this.ctx.resume();
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  private vibrate(pattern: number | number[]) {
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      try {
        navigator.vibrate(pattern);
      } catch {
        // Ignore vibration failures
      }
    }
  }

  private playTone(
    frequency: number,
    durationSec: number,
    startDelaySec = 0,
    type: OscillatorType = "sine",
    volume = 0.14
  ) {
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime + startDelaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(frequency, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  }

  /** Gentle rising chime when recording starts */
  playStartRecord() {
    this.vibrate(35);
    this.playTone(440, 0.12, 0, "sine", 0.13);
    this.playTone(620, 0.16, 0.09, "sine", 0.14);
  }

  /** Soft click when recording stops */
  playStopRecord() {
    this.vibrate(20);
    this.playTone(500, 0.08, 0, "triangle", 0.1);
    this.playTone(360, 0.1, 0.05, "sine", 0.09);
  }

  /** Pleasant two-note confirmation chime on save */
  playSaveSuccess() {
    this.vibrate([30, 40, 50]);
    this.playTone(523.25, 0.16, 0, "sine", 0.15); // C5
    this.playTone(783.99, 0.28, 0.12, "sine", 0.16); // G5
  }

  /** Gentle low tone on error or retry */
  playError() {
    this.vibrate([60, 40, 60]);
    this.playTone(260, 0.18, 0, "triangle", 0.12);
    this.playTone(200, 0.24, 0.14, "triangle", 0.12);
  }

  /** Subtle tap feedback */
  playTap() {
    this.vibrate(12);
    this.playTone(640, 0.045, 0, "sine", 0.06);
  }
}

export const soundEffects = new SoundEffectsService();
