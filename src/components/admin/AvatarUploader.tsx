"use client";

import React, { useRef, useState } from "react";
import { Camera, Loader2 } from "lucide-react";
import { getSupabaseClient } from "@/lib/supabase/client";
import { useApp } from "@/components/providers/AppProvider";
import { PersonAvatar } from "@/components/shared/PersonAvatar";

interface AvatarUploaderProps {
  currentPath: string | null;
  name: string;
  onUploaded: (newPath: string) => void;
  size?: number;
}

export function AvatarUploader({
  currentPath,
  name,
  onUploaded,
  size = 52,
}: AvatarUploaderProps) {
  const { user } = useApp();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !user) return;
    const supabase = getSupabaseClient();
    if (!supabase) return;

    setUploading(true);
    try {
      const ext = (file.name.split(".").pop() || "jpg").toLowerCase();
      const safeExt = ["jpg", "jpeg", "png", "webp"].includes(ext) ? ext : "jpg";
      const filePath = `${user.id}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${safeExt}`;

      const { error } = await supabase.storage
        .from("avatars")
        .upload(filePath, file, {
          contentType: file.type || "image/jpeg",
          upsert: false,
        });

      if (error) throw error;
      onUploaded(filePath);
    } catch (err) {
      console.error("Avatar upload failed:", err);
      alert("تعذر رفع الصورة. تأكد من إعداد bucket باسم avatars في Supabase.");
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="relative inline-block">
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        onChange={handleFile}
        className="hidden"
      />
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        disabled={uploading}
        title="تغيير الصورة"
        className="group relative rounded-full focus:outline-none"
      >
        <PersonAvatar path={currentPath} name={name} size={size} />
        <span className="absolute -bottom-0.5 -left-0.5 flex h-6 w-6 items-center justify-center rounded-full bg-slate-900 text-white shadow-sm ring-2 ring-white">
          {uploading ? (
            <Loader2 size={12} className="animate-spin" />
          ) : (
            <Camera size={12} />
          )}
        </span>
      </button>
    </div>
  );
}
