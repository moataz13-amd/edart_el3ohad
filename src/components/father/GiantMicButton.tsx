"use client";

import React from "react";
import { Mic, Square, Loader2 } from "lucide-react";

interface GiantMicButtonProps {
  isRecording: boolean;
  isProcessing: boolean;
  audioLevel: number; // 0..1
  disabled?: boolean;
  onPress: () => void;
}

export function GiantMicButton({
  isRecording,
  isProcessing,
  audioLevel,
  disabled = false,
  onPress,
}: GiantMicButtonProps) {
  const ringScale = isRecording ? 1.08 + audioLevel * 0.42 : 1;
  const ringOpacity = isRecording ? 0.22 + audioLevel * 0.35 : 0;

  return (
    <div className="relative flex items-center justify-center">
      {/* Live Audio Waveform Ring */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute h-[116px] w-[116px] rounded-full transition-transform duration-75 ease-out"
        style={{
          backgroundColor: isRecording ? "#DC2626" : "#059669",
          transform: `scale(${ringScale})`,
          opacity: ringOpacity,
        }}
      />

      {isRecording && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute h-[116px] w-[116px] rounded-full border-4 border-red-400/60 transition-transform duration-100 ease-out"
          style={{
            transform: `scale(${1.12 + audioLevel * 0.55})`,
          }}
        />
      )}

      <button
        type="button"
        onClick={onPress}
        disabled={disabled || isProcessing}
        aria-label={isRecording ? "إيقاف التسجيل" : "ابدأ الكلام"}
        className={`relative z-10 flex h-[116px] w-[116px] items-center justify-center rounded-full text-white transition active:scale-95 disabled:opacity-60 ${
          isRecording
            ? "bg-[#DC2626] shadow-[0_14px_34px_rgba(220,38,38,0.38)]"
            : isProcessing
              ? "bg-slate-600 shadow-lg"
              : "bg-[#059669] animate-mic-idle"
        }`}
      >
        {isProcessing ? (
          <Loader2 size={46} strokeWidth={2.5} className="animate-spin" />
        ) : isRecording ? (
          <Square size={40} strokeWidth={2.5} fill="currentColor" />
        ) : (
          <Mic size={52} strokeWidth={2.3} />
        )}
      </button>
    </div>
  );
}
