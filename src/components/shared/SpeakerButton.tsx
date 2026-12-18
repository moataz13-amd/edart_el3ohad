"use client";

import React from "react";
import { Volume2 } from "lucide-react";
import { voiceSpeaker } from "@/lib/services/voiceSpeaker";
import { soundEffects } from "@/lib/services/soundEffects";

interface SpeakerButtonProps {
  text: string;
  audioBase64?: string | null;
  size?: "sm" | "md" | "lg";
  color?: string;
  label?: string;
  className?: string;
}

const SIZE_CLASSES = {
  sm: "h-12 w-12",
  md: "h-14 w-14",
  lg: "h-16 w-16",
};

const ICON_SIZES = {
  sm: 24,
  md: 28,
  lg: 32,
};

export function SpeakerButton({
  text,
  audioBase64 = null,
  size = "md",
  color = "#059669",
  label = "اقرأ بصوت",
  className = "",
}: SpeakerButtonProps) {
  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    soundEffects.playTap();
    voiceSpeaker.speak(text, audioBase64);
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      aria-label={label}
      className={`inline-flex shrink-0 items-center justify-center rounded-2xl border border-slate-100 bg-white shadow-sm transition active:scale-95 ${SIZE_CLASSES[size]} ${className}`}
      style={{ color }}
    >
      <Volume2 size={ICON_SIZES[size]} strokeWidth={2.3} />
    </button>
  );
}
