"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import type { Session, User } from "@supabase/supabase-js";
import {
  getSupabaseClient,
  isSupabaseConfigured,
} from "@/lib/supabase/client";
import type {
  AppSettings,
  Contact,
  NumeralSystem,
  Supplier,
} from "@/lib/types/database";
import { voiceSpeaker } from "@/lib/services/voiceSpeaker";

const NUMERAL_STORAGE_KEY = "edart_el3ohad_numeral_system";

interface AppContextValue {
  configured: boolean;
  session: Session | null;
  user: User | null;
  authLoading: boolean;
  numeralSystem: NumeralSystem;
  setNumeralSystem: (system: NumeralSystem) => Promise<void>;
  settings: AppSettings | null;
  refreshSettings: () => Promise<void>;
  contacts: Contact[];
  suppliers: Supplier[];
  refreshDirectory: () => Promise<void>;
  isOnline: boolean;
  isSpeaking: boolean;
  dataVersion: number;
  bumpDataVersion: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [numeralSystem, setNumeralSystemState] =
    useState<NumeralSystem>("western");
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [isOnline, setIsOnline] = useState(true);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [dataVersion, setDataVersion] = useState(0);

  const bumpDataVersion = useCallback(() => {
    setDataVersion((v) => v + 1);
  }, []);

  // Hydrate numeral system from localStorage immediately
  useEffect(() => {
    if (typeof window === "undefined") return;
    const saved = window.localStorage.getItem(NUMERAL_STORAGE_KEY);
    if (saved === "western" || saved === "eastern") {
      setNumeralSystemState(saved);
    }
    setIsOnline(navigator.onLine);
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  // Track global TTS speaking state
  useEffect(() => {
    return voiceSpeaker.onStateChange(setIsSpeaking);
  }, []);

  // Subscribe to Supabase Auth session
  useEffect(() => {
    const supabase = getSupabaseClient();
    if (!supabase) {
      setAuthLoading(false);
      return;
    }

    let mounted = true;
    void supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      setSession(data.session ?? null);
      voiceSpeaker.setAccessToken(data.session?.access_token ?? null);
      setAuthLoading(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange(
      (_event, nextSession) => {
        setSession(nextSession ?? null);
        voiceSpeaker.setAccessToken(nextSession?.access_token ?? null);
        setAuthLoading(false);
      }
    );

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  const refreshSettings = useCallback(async () => {
    const supabase = getSupabaseClient();
    const userId = session?.user?.id;
    if (!supabase || !userId) {
      setSettings(null);
      return;
    }

    const { data } = await supabase
      .from("app_settings")
      .select("*")
      .eq("user_id", userId)
      .maybeSingle();

    if (data) {
      const typed = data as AppSettings;
      setSettings(typed);
      setNumeralSystemState(typed.numeral_system);
      if (typeof window !== "undefined") {
        window.localStorage.setItem(NUMERAL_STORAGE_KEY, typed.numeral_system);
      }
    } else {
      setSettings(null);
    }
  }, [session?.user?.id]);

  const refreshDirectory = useCallback(async () => {
    const supabase = getSupabaseClient();
    if (!supabase || !session?.user?.id) {
      setContacts([]);
      setSuppliers([]);
      return;
    }

    const [contactsRes, suppliersRes] = await Promise.all([
      supabase.from("contacts").select("*").order("full_name"),
      supabase.from("suppliers").select("*").order("name"),
    ]);

    if (contactsRes.data) setContacts(contactsRes.data as Contact[]);
    if (suppliersRes.data) setSuppliers(suppliersRes.data as Supplier[]);
  }, [session?.user?.id]);

  useEffect(() => {
    if (session?.user?.id) {
      void refreshSettings();
      void refreshDirectory();
    } else {
      setSettings(null);
      setContacts([]);
      setSuppliers([]);
    }
  }, [session?.user?.id, refreshSettings, refreshDirectory]);

  const setNumeralSystem = useCallback(
    async (system: NumeralSystem) => {
      setNumeralSystemState(system);
      if (typeof window !== "undefined") {
        window.localStorage.setItem(NUMERAL_STORAGE_KEY, system);
      }
      const supabase = getSupabaseClient();
      const userId = session?.user?.id;
      if (!supabase || !userId) return;

      await supabase.from("app_settings").upsert(
        {
          user_id: userId,
          numeral_system: system,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "user_id" }
      );
      await refreshSettings();
    },
    [session?.user?.id, refreshSettings]
  );

  const value = useMemo<AppContextValue>(
    () => ({
      configured: isSupabaseConfigured,
      session,
      user: session?.user ?? null,
      authLoading,
      numeralSystem,
      setNumeralSystem,
      settings,
      refreshSettings,
      contacts,
      suppliers,
      refreshDirectory,
      isOnline,
      isSpeaking,
      dataVersion,
      bumpDataVersion,
    }),
    [
      session,
      authLoading,
      numeralSystem,
      setNumeralSystem,
      settings,
      refreshSettings,
      contacts,
      suppliers,
      refreshDirectory,
      isOnline,
      isSpeaking,
      dataVersion,
      bumpDataVersion,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error("useApp must be used inside AppProvider");
  }
  return ctx;
}
