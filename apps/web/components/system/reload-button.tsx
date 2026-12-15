"use client";
import { Button } from "@/components/ui/button";

/** X3's one action: look again (the page says nothing but "back soon", so a reload is the way to find out). */
export function ReloadButton({ children }: { children: string }) {
  return (
    <Button variant="outline" size="lg" onClick={() => window.location.reload()}>
      {children}
    </Button>
  );
}
