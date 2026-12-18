"use client";

import React, { useRef, useState } from "react";
import { Camera, Loader2 } from "lucide-react";
import { getSupabaseClient } from "@/lib/supabase/client";
import { useApp } from "@/components/providers/AppProvider";
import { soundEffects } from "@/lib/services/soundEffects";
import { voiceSpeaker } from "@/lib/services/voiceSpeaker";

interface QuickCameraButtonProps {
  onSaved?: (handoverId: string) => void;
}

export function QuickCameraButton({ onSaved }: QuickCameraButtonProps) {
  const { user, bumpDataVersion } = useApp();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    const supabase = getSupabaseClient();
    if (!supabase || !user) {
      soundEffects.playError();
      voiceSpeaker.speak("لازم تسجيل الدخول الأول من الإعدادات");
      return;
    }

    setUploading(true);
    soundEffects.playTap();
    try {
      const ext = (file.name.split(".").pop() || "jpg").toLowerCase();
      const safeExt = ["jpg", "jpeg", "png", "webp"].includes(ext) ? ext : "jpg";
      const filePath = `${user.id}/${Date.now()}.${safeExt}`;

      const { error: uploadError } = await supabase.storage
        .from("receipts")
        .upload(filePath, file, {
          contentType: file.type || "image/jpeg",
          upsert: false,
        });

      if (uploadError) throw uploadError;

      const { data: inserted, error: insertError } = await supabase
        .from("handovers")
        .insert({
          user_id: user.id,
          reference_type: "general",
          description: "صورة إيصال تسليم",
          receipt_image_url: filePath,
          status: "pending",
        })
        .select("id")
        .single();

      if (insertError) throw insertError;

      soundEffects.playSaveSuccess();
      voiceSpeaker.speak("تمام، الصورة اتحفظت");
      bumpDataVersion();
      if (inserted?.id) onSaved?.(inserted.id as string);
    } catch (err) {
      console.error("Quick camera upload error:", err);
      soundEffects.playError();
      voiceSpeaker.speak("مقدرتش أحفظ الصورة، جرب تاني");
    } finally {
      setUploading(false);
    }
  };

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleFileChange}
        className="hidden"
      />
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        disabled={uploading}
        aria-label="تصوير إيصال تسليم"
        className="bento-tile flex h-[68px] w-full items-center justify-center gap-3 px-4 transition hover:bg-white active:scale-[0.97] disabled:opacity-60"
        style={{ color: "#0D9488" }}
      >
        <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#F0FDFA]">
          {uploading ? (
            <Loader2 size={26} strokeWidth={2.3} className="animate-spin" />
          ) : (
            <Camera size={28} strokeWidth={2.3} />
          )}
        </span>
        <span className="text-sm font-bold text-slate-500">التسليم</span>
      </button>
    </>
  );
}
