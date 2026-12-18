"use client";

import React from "react";
import { X } from "lucide-react";
import type { PersonCandidate } from "@/lib/types/database";
import { PersonAvatar } from "@/components/shared/PersonAvatar";
import { SpeakerButton } from "@/components/shared/SpeakerButton";
import { soundEffects } from "@/lib/services/soundEffects";

interface PhotoPickModalProps {
  open: boolean;
  candidates: PersonCandidate[];
  onPick: (candidate: PersonCandidate) => void;
  onCancel: () => void;
}

export function PhotoPickModal({
  open,
  candidates,
  onPick,
  onCancel,
}: PhotoPickModalProps) {
  if (!open || candidates.length === 0) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-4 backdrop-blur-[2px] sm:items-center"
      role="dialog"
      aria-modal="true"
    >
      <div className="father-mode w-full max-w-md rounded-[32px] bg-white p-6 shadow-2xl">
        <div className="mb-6 flex items-center justify-between">
          <SpeakerButton
            text="تقصد مين؟ دوس على صورته"
            size="md"
            color="#2563EB"
          />
          <button
            type="button"
            onClick={() => {
              soundEffects.playTap();
              onCancel();
            }}
            aria-label="إغلاق"
            className="flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-600 active:scale-95"
          >
            <X size={28} strokeWidth={2.5} />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-4">
          {candidates.slice(0, 3).map((person) => (
            <button
              key={person.id}
              type="button"
              onClick={() => {
                soundEffects.playTap();
                onPick(person);
              }}
              className="flex flex-col items-center gap-3 rounded-3xl border-2 border-slate-100 bg-slate-50/60 p-4 transition active:scale-95 active:border-emerald-500"
            >
              <PersonAvatar
                path={person.avatar_url}
                name={person.name}
                size={96}
                accentColor={person.kind === "supplier" ? "#2563EB" : "#EA580C"}
              />
              <span className="text-center text-base font-bold text-slate-800">
                {person.name}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
