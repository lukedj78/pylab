"use client";

import { type ReactNode, useEffect, useState } from "react";

/** Shows a loading state only when loading lasts: nothing for the first 300 ms, so a fast page never flickers. */
export function Delayed({ children, ms = 300 }: { children: ReactNode; ms?: number }) {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setShown(true), ms);
    return () => clearTimeout(timer);
  }, [ms]);
  return shown ? children : null;
}
