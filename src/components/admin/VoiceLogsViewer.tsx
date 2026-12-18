"use client";

import React, { useCallback, useEffect, useState } from "react";
import { CheckCircle2, XCircle, ChevronDown, ChevronUp } from "lucide-react";
import { getSupabaseClient } from "@/lib/supabase/client";
import { useApp } from "@/components/providers/AppProvider";
import type { VoiceLog } from "@/lib/types/database";

export function VoiceLogsViewer() {
  const { user, dataVersion } = useApp();
  const [logs, setLogs] = useState<VoiceLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedId, setExpandedId] = useState<string | null>(null);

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

  if (loading) {
    return <p className="py-10 text-center text-sm text-slate-500">جاري التحميل...</p>;
  }

  if (logs.length === 0) {
    return (
      <div className="rounded-2xl bg-white p-8 text-center text-slate-500 ring-1 ring-slate-200">
        لا توجد تسجيلات صوتية حتى الآن.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {logs.map((log) => {
        const isOpen = expandedId === log.id;
        return (
          <div
            key={log.id}
            className="overflow-hidden rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  {log.confirmed ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-700">
                      <CheckCircle2 size={14} /> محفوظ
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-bold text-amber-700">
                      <XCircle size={14} /> ملغي / غير مؤكد
                    </span>
                  )}
                  <span className="text-xs text-slate-400">
                    {new Date(log.created_at).toLocaleString("ar-EG")}
                  </span>
                </div>
                <p className="text-sm font-bold text-slate-900">
                  {log.raw_transcript || "(بدون نص)"}
                </p>
                {log.confirmation_speech && (
                  <p className="text-xs text-slate-500">
                    رد المساعد: {log.confirmation_speech}
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={() => setExpandedId(isOpen ? null : log.id)}
                className="inline-flex items-center gap-1 rounded-xl bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-200"
              >
                JSON {isOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
              </button>
            </div>

            {isOpen && (
              <pre
                dir="ltr"
                className="mt-3 max-h-64 overflow-auto rounded-xl bg-slate-900 p-3 text-left text-xs text-emerald-300"
              >
                {JSON.stringify(log.parsed_json, null, 2)}
              </pre>
            )}
          </div>
        );
      })}
    </div>
  );
}
