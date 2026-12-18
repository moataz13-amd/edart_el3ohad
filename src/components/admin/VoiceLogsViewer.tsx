"use client";

import React, { useCallback, useEffect, useState } from "react";
import { CheckCircle2, XCircle, ChevronDown, ChevronUp, Mic } from "lucide-react";
import { getSupabaseClient } from "@/lib/supabase/client";
import { useApp } from "@/components/providers/AppProvider";
import type { VoiceLog } from "@/lib/types/database";

type LogFilter = "all" | "confirmed" | "cancelled";

export function VoiceLogsViewer() {
  const { user, dataVersion } = useApp();
  const [logs, setLogs] = useState<VoiceLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [filter, setFilter] = useState<LogFilter>("all");

  const load = useCallback(async () => {
    const supabase = getSupabaseClient();
    if (!supabase || !user) return;
    setLoading(true);
    const { data } = await supabase
      .from("voice_logs")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(100);
    setLogs((data ?? []) as VoiceLog[]);
    setLoading(false);
  }, [user]);

  useEffect(() => {
    void load();
  }, [load, dataVersion]);

  const visibleLogs = logs.filter((l) => {
    if (filter === "confirmed") return l.confirmed;
    if (filter === "cancelled") return !l.confirmed;
    return true;
  });

  if (loading) {
    return (
      <div className="space-y-3">
        {[1, 2, 3].map((i) => (
          <div key={i} className="h-24 animate-pulse rounded-2xl bg-white/80" />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            { id: "all", label: `الكل (${logs.length})` },
            {
              id: "confirmed",
              label: `محفوظ (${logs.filter((l) => l.confirmed).length})`,
            },
            {
              id: "cancelled",
              label: `ملغي (${logs.filter((l) => !l.confirmed).length})`,
            },
          ] as Array<{ id: LogFilter; label: string }>
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setFilter(item.id)}
            className={`rounded-xl px-3.5 py-2 text-xs font-bold transition ${
              filter === item.id
                ? "bg-slate-900 text-white shadow-sm"
                : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {visibleLogs.length === 0 ? (
        <div className="admin-card flex flex-col items-center gap-2 p-12 text-center text-sm font-bold text-slate-400">
          <Mic size={28} className="text-slate-300" />
          لا توجد تسجيلات صوتية مطابقة.
        </div>
      ) : (
        <div className="space-y-3">
          {visibleLogs.map((log) => {
            const isOpen = expandedId === log.id;
            return (
              <div
                key={log.id}
                className="admin-card overflow-hidden p-4 transition hover:shadow-md"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      {log.confirmed ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-700 ring-1 ring-emerald-200">
                          <CheckCircle2 size={13} /> محفوظ
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-bold text-amber-700 ring-1 ring-amber-200">
                          <XCircle size={13} /> ملغي / غير مؤكد
                        </span>
                      )}
                      <span className="text-xs font-medium text-slate-400">
                        {new Date(log.created_at).toLocaleString("ar-EG")}
                      </span>
                    </div>
                    <p className="text-sm font-extrabold text-slate-900">
                      {log.raw_transcript || "(بدون نص)"}
                    </p>
                    {log.confirmation_speech && (
                      <p className="text-xs font-medium text-slate-500">
                        رد المساعد: {log.confirmation_speech}
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => setExpandedId(isOpen ? null : log.id)}
                    className="inline-flex items-center gap-1 rounded-xl bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-700 transition hover:bg-slate-200"
                  >
                    JSON{" "}
                    {isOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                  </button>
                </div>

                {isOpen && (
                  <pre
                    dir="ltr"
                    className="mt-3 max-h-64 overflow-auto rounded-xl bg-slate-900 p-3.5 text-left text-xs text-emerald-300"
                  >
                    {JSON.stringify(log.parsed_json, null, 2)}
                  </pre>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
