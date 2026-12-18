"use client";

import React, { useEffect, useState } from "react";
import { User } from "lucide-react";
import { getSignedStorageUrl } from "@/lib/supabase/client";

interface PersonAvatarProps {
  path: string | null | undefined;
  name?: string | null;
  size?: number;
  accentColor?: string;
  className?: string;
}

export function PersonAvatar({
  path,
  name,
  size = 56,
  accentColor = "#2563EB",
  className = "",
}: PersonAvatarProps) {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    if (!path) {
      setUrl(null);
      return;
    }
    void getSignedStorageUrl("avatars", path).then((signed) => {
      if (active) setUrl(signed);
    });
    return () => {
      active = false;
    };
  }, [path]);

  return (
    <div
      className={`relative shrink-0 overflow-hidden rounded-full border-2 border-white shadow-sm flex items-center justify-center ${className}`}
      style={{
        width: size,
        height: size,
        backgroundColor: `${accentColor}15`,
        color: accentColor,
      }}
      aria-label={name ?? "شخص"}
    >
      {url ? (
        <img
          src={url}
          alt={name ?? "صورة الشخص"}
          className="h-full w-full object-cover"
        />
      ) : (
        <User size={Math.round(size * 0.5)} strokeWidth={2.2} />
      )}
    </div>
  );
}
