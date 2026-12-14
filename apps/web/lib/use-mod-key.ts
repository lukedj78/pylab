"use client";

import { useEffect, useState } from "react";

/** The modifier key to show in shortcut hints: ⌘ on Apple devices, Ctrl everywhere else. Server and first paint say Ctrl. */
export function useModKey(): string {
  const [key, setKey] = useState("Ctrl");
  useEffect(() => {
    const platform =
      (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData?.platform ??
      navigator.platform ??
      "";
    if (/mac|iphone|ipad|ipod/i.test(platform)) setKey("⌘");
  }, []);
  return key;
}
