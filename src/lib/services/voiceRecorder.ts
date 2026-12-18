"use client";

export interface RecordedAudio {
  blob: Blob;
  mimeType: string;
  durationMs: number;
  peakLevel: number; // 0..1 peak amplitude captured (used to detect muted/silent mics)
}

const TARGET_SAMPLE_RATE = 16000;

const PREFERRED_FALLBACK_MIMES = [
  "audio/webm;codecs=opus",
  "audio/webm",
  "audio/mp4",
  "audio/ogg;codecs=opus",
];

function pickFallbackMimeType(): string {
  if (typeof window === "undefined" || typeof MediaRecorder === "undefined") {
    return "";
  }
  for (const type of PREFERRED_FALLBACK_MIMES) {
    if (MediaRecorder.isTypeSupported(type)) {
      return type;
    }
  }
  return "";
}

/**
 * Downsample Float32 PCM from device rate (e.g. 48kHz / 44.1kHz) to 16kHz mono
 * using box-averaging (anti-aliased, super crisp for speech recognition).
 */
function downsampleTo16k(
  buffers: Float32Array[],
  inputSampleRate: number,
  targetSampleRate = TARGET_SAMPLE_RATE
): Float32Array {
  let totalLength = 0;
  for (const b of buffers) totalLength += b.length;
  const merged = new Float32Array(totalLength);
  let offset = 0;
  for (const b of buffers) {
    merged.set(b, offset);
    offset += b.length;
  }

  if (inputSampleRate === targetSampleRate) {
    return merged;
  }

  const ratio = inputSampleRate / targetSampleRate;
  const outLength = Math.max(1, Math.round(merged.length / ratio));
  const result = new Float32Array(outLength);

  let pos = 0;
  for (let i = 0; i < outLength; i++) {
    const start = Math.floor(i * ratio);
    const end = Math.min(merged.length, Math.floor((i + 1) * ratio));
    let sum = 0;
    let count = 0;
    for (let j = start; j < end; j++) {
      sum += merged[j];
      count++;
    }
    result[pos++] = count > 0 ? sum / count : merged[Math.min(start, merged.length - 1)];
  }
  return result;
}

/**
 * Encode Float32 mono PCM (-1..1) into a standard 16-bit PCM WAV Blob.
 * Soft-normalizes quiet voices gently (up to 4x gain) without clipping.
 */
function encodeWavBlob(samples: Float32Array, sampleRate: number): Blob {
  // Soft normalize quiet mics so older/softer voices come through crystal clear
  let peak = 0;
  for (let i = 0; i < samples.length; i++) {
    const abs = Math.abs(samples[i]);
    if (abs > peak) peak = abs;
  }
  const gain = peak > 0.01 && peak < 0.7 ? Math.min(4, 0.85 / peak) : 1;

  const byteLength = samples.length * 2;
  const buffer = new ArrayBuffer(44 + byteLength);
  const view = new DataView(buffer);

  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeString(0, "RIFF");
  view.setUint32(4, 36 + byteLength, true);
  writeString(8, "WAVE");
  writeString(12, "fmt ");
  view.setUint32(16, 16, true); // PCM chunk length
  view.setUint16(20, 1, true); // Linear PCM
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); // Byte rate
  view.setUint16(32, 2, true); // Block align
  view.setUint16(34, 16, true); // 16-bit
  writeString(36, "data");
  view.setUint32(40, byteLength, true);

  let pos = 44;
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i] * gain));
    view.setInt16(pos, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    pos += 2;
  }

  return new Blob([buffer], { type: "audio/wav" });
}

export class VoiceRecorder {
  private stream: MediaStream | null = null;
  private audioCtx: AudioContext | null = null;
  private sourceNode: MediaStreamAudioSourceNode | null = null;
  private processorNode: ScriptProcessorNode | null = null;
  private muteGainNode: GainNode | null = null;
  private pcmChunks: Float32Array[] = [];
  private sampleRate = 48000;
  private startedAt = 0;
  private peakLevel = 0;
  private onLevel?: (level: number) => void;

  // Fallback MediaRecorder path (only if Web Audio API fails)
  private fallbackRecorder: MediaRecorder | null = null;
  private fallbackChunks: BlobPart[] = [];
  private fallbackMime = "";
  private mode: "wav" | "fallback" = "wav";

  private async openMicStream(): Promise<MediaStream> {
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      throw new Error("المتصفح لا يدعم تسجيل الصوت");
    }

    // Prefer clean mono voice capture without aggressive echo clipping
    try {
      return await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
    } catch {
      // Fallback for older/strict browsers that reject constraints
      return await navigator.mediaDevices.getUserMedia({ audio: true });
    }
  }

  async start(onLevel?: (level: number) => void): Promise<void> {
    this.onLevel = onLevel;
    this.pcmChunks = [];
    this.fallbackChunks = [];
    this.peakLevel = 0;

    this.stream = await this.openMicStream();
    this.startedAt = Date.now();

    // Primary path: pristine 16kHz 16-bit mono WAV via Web Audio API
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) throw new Error("No AudioContext");

      const ctx = new AudioCtx();
      this.audioCtx = ctx;
      if (ctx.state === "suspended") {
        await ctx.resume();
      }
      this.sampleRate = ctx.sampleRate || 48000;

      const source = ctx.createMediaStreamSource(this.stream);
      this.sourceNode = source;

      // 4096 buffer gives smooth, dropout-free capture on mobile & desktop
      const processor = ctx.createScriptProcessor(4096, 1, 1);
      this.processorNode = processor;

      // Connect through a zero-gain node so speaker never feeds back
      const muteGain = ctx.createGain();
      muteGain.gain.value = 0;
      this.muteGainNode = muteGain;

      processor.onaudioprocess = (event) => {
        const input = event.inputBuffer.getChannelData(0);
        const copy = new Float32Array(input.length);
        copy.set(input);
        this.pcmChunks.push(copy);

        // Compute RMS & peak level for smooth live waveform ring
        let sumSq = 0;
        let framePeak = 0;
        for (let i = 0; i < input.length; i++) {
          const v = input[i];
          const abs = Math.abs(v);
          if (abs > framePeak) framePeak = abs;
          sumSq += v * v;
        }
        if (framePeak > this.peakLevel) this.peakLevel = framePeak;
        const rms = Math.sqrt(sumSq / input.length);
        const level = Math.min(1, rms * 5.5);
        this.onLevel?.(level);
      };

      source.connect(processor);
      processor.connect(muteGain);
      muteGain.connect(ctx.destination);
      this.mode = "wav";
      return;
    } catch {
      // Fall back cleanly to MediaRecorder (without tiny timeslice!)
      this.cleanupAudioGraph();
      this.mode = "fallback";
    }

    const mimeType = pickFallbackMimeType();
    const options: MediaRecorderOptions = mimeType ? { mimeType } : {};
    const recorder = new MediaRecorder(this.stream, options);
    this.fallbackRecorder = recorder;
    this.fallbackMime = recorder.mimeType || mimeType || "audio/webm";
    this.fallbackChunks = [];

    recorder.ondataavailable = (event) => {
      if (event.data && event.data.size > 0) {
        this.fallbackChunks.push(event.data);
      }
    };

    // Start WITHOUT a tiny timeslice so headers stay intact on iOS Safari & Android Chrome
    recorder.start();
    // Simulate a gentle non-zero level in fallback mode
    this.peakLevel = 0.5;
    this.onLevel?.(0.35);
  }

  async stop(): Promise<RecordedAudio> {
    const durationMs = Math.max(0, Date.now() - this.startedAt);

    if (this.mode === "wav") {
      // Capture final buffer frames cleanly before disconnecting
      const chunks = this.pcmChunks.slice();
      const rate = this.sampleRate;
      const peak = this.peakLevel;
      this.cleanup();

      const samples16k = downsampleTo16k(chunks, rate, TARGET_SAMPLE_RATE);
      const blob = encodeWavBlob(samples16k, TARGET_SAMPLE_RATE);
      return {
        blob,
        mimeType: "audio/wav",
        durationMs,
        peakLevel: peak,
      };
    }

    const recorder = this.fallbackRecorder;
    if (!recorder) {
      this.cleanup();
      throw new Error("لا يوجد تسجيل نشط");
    }

    const finalMime = this.fallbackMime || "audio/webm";
    const blob = await new Promise<Blob>((resolve, reject) => {
      recorder.onstop = () => {
        try {
          resolve(new Blob(this.fallbackChunks, { type: finalMime }));
        } catch (err) {
          reject(err);
        }
      };
      recorder.onerror = () => reject(new Error("تعذر إنهاء التسجيل"));
      try {
        if (recorder.state !== "inactive") {
          recorder.stop();
        } else {
          resolve(new Blob(this.fallbackChunks, { type: finalMime }));
        }
      } catch (err) {
        reject(err);
      }
    });

    this.cleanup();
    return {
      blob,
      mimeType: finalMime,
      durationMs,
      peakLevel: this.peakLevel || 0.5,
    };
  }

  cancel() {
    if (this.fallbackRecorder && this.fallbackRecorder.state !== "inactive") {
      try {
        this.fallbackRecorder.stop();
      } catch {
        // Ignore
      }
    }
    this.cleanup();
  }

  private cleanupAudioGraph() {
    if (this.processorNode) {
      this.processorNode.onaudioprocess = null;
      try {
        this.processorNode.disconnect();
      } catch {
        // Ignore
      }
      this.processorNode = null;
    }
    if (this.sourceNode) {
      try {
        this.sourceNode.disconnect();
      } catch {
        // Ignore
      }
      this.sourceNode = null;
    }
    if (this.muteGainNode) {
      try {
        this.muteGainNode.disconnect();
      } catch {
        // Ignore
      }
      this.muteGainNode = null;
    }
    if (this.audioCtx) {
      try {
        void this.audioCtx.close();
      } catch {
        // Ignore
      }
      this.audioCtx = null;
    }
  }

  private cleanup() {
    this.onLevel?.(0);
    this.cleanupAudioGraph();
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    this.fallbackRecorder = null;
    this.fallbackChunks = [];
    this.pcmChunks = [];
  }
}
