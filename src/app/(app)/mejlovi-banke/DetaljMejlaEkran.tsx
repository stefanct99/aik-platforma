import type { PrikazDetalja } from "@/lib/bank-emails";
import type { DetaljMejla } from "@/lib/bank-emails-db";
import { DetaljMejlaDesktop } from "./DetaljMejlaDesktop";
import { DetaljMejlaTelefon } from "./DetaljMejlaTelefon";

export function DetaljMejlaEkran(props: { mejl: DetaljMejla; prikaz: PrikazDetalja; sada: Date }) {
  return (
    <>
      <DetaljMejlaDesktop {...props} />
      <DetaljMejlaTelefon {...props} />
    </>
  );
}
