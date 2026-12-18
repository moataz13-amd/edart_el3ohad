import {
  Wallet,
  Truck,
  Handshake,
  HandCoins,
  Sun,
  Camera,
  ClockAlert,
  ArrowDownLeft,
  ArrowUpRight,
  type LucideIcon,
} from "lucide-react";

export type CategorySlug =
  | "custody"
  | "trips"
  | "suppliers"
  | "loans"
  | "daily"
  | "handovers";

export interface CategoryTheme {
  slug: CategorySlug;
  label: string;
  color: string;
  bgTint: string;
  borderTint: string;
  icon: LucideIcon;
}

export const DIRECTION_THEME = {
  in: {
    color: "#059669",
    bgTint: "#ECFDF5",
    icon: ArrowDownLeft,
    label: "ليا",
  },
  out: {
    color: "#DC2626",
    bgTint: "#FEF2F2",
    icon: ArrowUpRight,
    label: "عليا",
  },
  offSchedule: {
    color: "#D97706",
    bgTint: "#FFFBEB",
    icon: ClockAlert,
    label: "في غير معادها",
  },
} as const;

export const CATEGORY_THEMES: Record<CategorySlug, CategoryTheme> = {
  custody: {
    slug: "custody",
    label: "العهد والمقبوضات",
    color: "#059669",
    bgTint: "#ECFDF5",
    borderTint: "#A7F3D0",
    icon: Wallet,
  },
  trips: {
    slug: "trips",
    label: "النقلات",
    color: "#EA580C",
    bgTint: "#FFF7ED",
    borderTint: "#FED7AA",
    icon: Truck,
  },
  suppliers: {
    slug: "suppliers",
    label: "الموردين",
    color: "#2563EB",
    bgTint: "#EFF6FF",
    borderTint: "#BFDBFE",
    icon: Handshake,
  },
  loans: {
    slug: "loans",
    label: "السلفات",
    color: "#7C3AED",
    bgTint: "#F5F3FF",
    borderTint: "#DDD6FE",
    icon: HandCoins,
  },
  daily: {
    slug: "daily",
    label: "اليومية",
    color: "#0284C7",
    bgTint: "#F0F9FF",
    borderTint: "#BAE6FD",
    icon: Sun,
  },
  handovers: {
    slug: "handovers",
    label: "التسليم",
    color: "#0D9488",
    bgTint: "#F0FDFA",
    borderTint: "#99F6E4",
    icon: Camera,
  },
};
