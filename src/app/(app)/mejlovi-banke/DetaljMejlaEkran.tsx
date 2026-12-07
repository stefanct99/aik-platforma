import type { PrikazDetalja } from "@/lib/bank-emails";
import type { DetaljMejla } from "@/lib/bank-emails-db";
import type { NeplacenaFaktura } from "@/lib/invoices";
import { DetaljMejlaDesktop } from "./DetaljMejlaDesktop";
import { DetaljMejlaTelefon } from "./DetaljMejlaTelefon";

export function DetaljMejlaEkran(props: {
  mejl: DetaljMejla;
  prikaz: PrikazDetalja;
  sada: Date;
  klijenti: { id: string; name: string }[];
  fakture: NeplacenaFaktura[];
  ownerName: string;
}) {
  return (
    <>
      <DetaljMejlaDesktop {...props} />
      <DetaljMejlaTelefon {...props} />
    </>
  );
}
