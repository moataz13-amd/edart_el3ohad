"use client";

import React from "react";
import { useApp } from "@/components/providers/AppProvider";
import { formatCurrency, formatNumber } from "@/lib/utils/formatCurrency";

interface NumeralTextProps {
  value: number | string | null | undefined;
  currency?: boolean;
  showUnit?: boolean;
  decimals?: number;
  className?: string;
}

export function NumeralText({
  value,
  currency = false,
  showUnit = false,
  decimals = 0,
  className = "",
}: NumeralTextProps) {
  const { numeralSystem } = useApp();
  const formatted = currency
    ? formatCurrency(value, numeralSystem, showUnit)
    : formatNumber(value, numeralSystem, decimals);

  return <span className={`tabular-nums ${className}`}>{formatted}</span>;
}
