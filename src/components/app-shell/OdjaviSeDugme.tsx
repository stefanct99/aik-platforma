"use client";

import type { ReactNode } from "react";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";

// children (meni korisnika, zadatak): opciono zamenjuje prikaz dugmeta (npr. ikonica + tekst, umesto
// golog teksta) - podrazumevano ponašanje (samo "Odjavi se") je nepromenjeno za postojeće pozive
// (Sidebar/BottomNav), odjava je i dalje BEZ potvrde (zadatak, tačka 2).
export function OdjaviSeDugme({ className, children }: { className?: string; children?: ReactNode }) {
  const router = useRouter();

  async function odjaviSe() {
    await authClient.signOut();
    router.push("/prijava");
  }

  return (
    <button type="button" onClick={odjaviSe} className={className}>
      {children ?? "Odjavi se"}
    </button>
  );
}
