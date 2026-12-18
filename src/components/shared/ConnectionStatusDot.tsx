"use client";

import React from "react";
import { useApp } from "@/components/providers/AppProvider";

export function ConnectionStatusDot() {
  const { isOnline } = useApp();
  return (
    <span
      title={isOnline ? "متصل" : "غير متصل بالإنترنت"}
      aria-label={isOnline ? "متصل" : "غير متصل"}
      className={`inline-block h-2.5 w-2.5 rounded-full transition-colors ${
        isOnline ? "bg-emerald-500" : "bg-amber-500 animate-pulse"
      }`}
    />
  );
}
