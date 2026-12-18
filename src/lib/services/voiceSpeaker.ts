"use client";

/**
 * Two-way Egyptian Arabic speaker service.
 * Priority:
 * 1) Pre-generated server `audio_base64` (data:audio/wav;base64,... from Gemini TTS)
 * 2) Cached / on-demand server `/api/tts` (natural Egyptian Arabic voice)
 * 3) Clean fallback to window.speechSynthesis (waiting for voiceschanged, preferring ar-EG)
 */
class VoiceSpeakerService {
  private lastText = "";
  private lastAudioBase64: string | null = null;
  private currentAudio: HTMLAudioElement | null = null;
  private speakingCallbacks = new Set<(speaking: boolean) => void>();
  private accessToken: string | null = null;
  private ttsCache = new Map<string, string>();
  private activeRequestId = 0;

  setAccessToken(token: string | null) {
    this.accessToken = token;
  }

  onStateChange(cb: (speaking: boolean) => void): () => void {
    this.speakingCallbacks.add(cb);
    return () => {
      this.speakingCallbacks.delete(cb);
    };
  }

  private emit(speaking: boolean) {
    this.speakingCallbacks.forEach((cb) => cb(speaking));
  }

  private pickArabicVoice(): SpeechSynthesisVoice | null {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      return null;
    }
    const voices = window.speechSynthesis.getVoices();
    if (!voices.length) return null;

    // Prefer natural Egyptian voices first (e.g. Microsoft Salma / Shakir Online - Arabic (Egypt))
    const naturalEg = voices.find(
      (v) =>
        v.lang.toLowerCase().startsWith("ar-eg") &&
        /natural|neural|online|salma|shakir/i.test(v.name)
    );
    if (naturalEg) return naturalEg;

    const eg = voices.find((v) => v.lang.toLowerCase().startsWith("ar-eg"));
    if (eg) return eg;

    const sa = voices.find((v) => v.lang.toLowerCase().startsWith("ar-sa"));
    if (sa) return sa;

    const anyAr = voices.find((v) => v.lang.toLowerCase().startsWith("ar"));
    return anyAr ?? null;
  }

  stop() {
    this.activeRequestId += 1;
    if (this.currentAudio) {
      try {
        this.currentAudio.pause();
        this.currentAudio.currentTime = 0;
      } catch {
        // Ignore audio stop errors
      }
      this.currentAudio = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore speech cancel errors
      }
    }
    this.emit(false);
  }

  speak(text: string, audioBase64?: string | null, onEnd?: () => void) {
    if (!text && !audioBase64) return;
    this.stop();
    const requestId = this.activeRequestId;

    this.lastText = text;
    this.lastAudioBase64 = audioBase64 ?? null;

    // 1. Direct pre-generated base64 audio (from /api/parse-voice)
    if (audioBase64) {
      if (text) this.ttsCache.set(text.trim(), audioBase64);
      this.playBase64Audio(audioBase64, text, onEnd, requestId);
      return;
    }

    const trimmed = text.trim();
    if (!trimmed) {
      onEnd?.();
      return;
    }

    // 2. Check in-memory TTS cache
    const cached = this.ttsCache.get(trimmed);
    if (cached) {
      this.lastAudioBase64 = cached;
      this.playBase64Audio(cached, trimmed, onEnd, requestId);
      return;
    }

    // 3. Request natural Egyptian Arabic voice from server /api/tts if authenticated
    if (this.accessToken && typeof navigator !== "undefined" && navigator.onLine) {
      this.emit(true);
      void this.fetchServerTts(trimmed, this.accessToken)
        .then((dataUrl) => {
          if (requestId !== this.activeRequestId) return;
          if (dataUrl) {
            this.ttsCache.set(trimmed, dataUrl);
            this.lastAudioBase64 = dataUrl;
            this.playBase64Audio(dataUrl, trimmed, onEnd, requestId);
          } else {
            this.speakViaWebSpeech(trimmed, onEnd, requestId);
          }
        })
        .catch(() => {
          if (requestId !== this.activeRequestId) return;
          this.speakViaWebSpeech(trimmed, onEnd, requestId);
        });
      return;
    }

    // 4. Offline / unauthenticated fallback
    this.speakViaWebSpeech(trimmed, onEnd, requestId);
  }

  private async fetchServerTts(
    text: string,
    accessToken: string
  ): Promise<string | null> {
    const res = await fetch("/api/tts", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({ text }),
    });
    if (!res.ok) return null;
    const data = (await res.json().catch(() => null)) as {
      audio_base64?: string | null;
    } | null;
    return data?.audio_base64 ?? null;
  }

  private playBase64Audio(
    audioBase64: string,
    fallbackText: string,
    onEnd: (() => void) | undefined,
    requestId: number
  ) {
    if (typeof window === "undefined") {
      this.emit(false);
      onEnd?.();
      return;
    }

    try {
      const src = audioBase64.startsWith("data:")
        ? audioBase64
        : `data:audio/wav;base64,${audioBase64}`;
      const audio = new Audio(src);
      this.currentAudio = audio;
      this.emit(true);

      audio.onended = () => {
        if (requestId !== this.activeRequestId) return;
        this.currentAudio = null;
        this.emit(false);
        onEnd?.();
      };
      audio.onerror = () => {
        if (requestId !== this.activeRequestId) return;
        this.currentAudio = null;
        this.speakViaWebSpeech(fallbackText, onEnd, requestId);
      };
      void audio.play().catch(() => {
        if (requestId !== this.activeRequestId) return;
        this.currentAudio = null;
        this.speakViaWebSpeech(fallbackText, onEnd, requestId);
      });
    } catch {
      this.speakViaWebSpeech(fallbackText, onEnd, requestId);
    }
  }

  private speakViaWebSpeech(
    text: string,
    onEnd: (() => void) | undefined,
    requestId: number
  ) {
    if (
      typeof window === "undefined" ||
      !("speechSynthesis" in window) ||
      !text.trim()
    ) {
      this.emit(false);
      onEnd?.();
      return;
    }

    const doSpeak = () => {
      if (requestId !== this.activeRequestId) return;
      try {
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = "ar-EG";
        utterance.rate = 0.9;
        utterance.pitch = 1;

        const voice = this.pickArabicVoice();
        if (voice) {
          utterance.voice = voice;
          utterance.lang = voice.lang;
        }

        utterance.onstart = () => {
          if (requestId === this.activeRequestId) this.emit(true);
        };
        utterance.onend = () => {
          if (requestId !== this.activeRequestId) return;
          this.emit(false);
          onEnd?.();
        };
        utterance.onerror = () => {
          if (requestId !== this.activeRequestId) return;
          this.emit(false);
          onEnd?.();
        };

        window.speechSynthesis.speak(utterance);
      } catch {
        this.emit(false);
        onEnd?.();
      }
    };

    // Chrome loads speechSynthesis voices asynchronously on first use
    const existing = window.speechSynthesis.getVoices();
    if (existing.length > 0) {
      doSpeak();
    } else {
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        window.speechSynthesis.removeEventListener("voiceschanged", finish);
        doSpeak();
      };
      window.speechSynthesis.addEventListener("voiceschanged", finish);
      setTimeout(finish, 300);
    }
  }

  replay() {
    if (this.lastText || this.lastAudioBase64) {
      this.speak(this.lastText, this.lastAudioBase64);
    }
  }
}

export const voiceSpeaker = new VoiceSpeakerService();
