import { createContext } from "react";

// Roles on a shared committee. The database enforces them (supabase/migrations/0048_chamber_roles.sql); the app only
// hides or disables what a role can't do.
//   Head Chair   the person who shared it, and anyone they make one: everything.
//   Co-Chair     everything but ending the committee; adds and removes Note-Passers only.
//   Note-Passer  view-only: opens the display from the console, changes nothing.
// An "admin" is a Collex admin on the committee, who counts as a Head Chair.
export type ChamberRole = "owner" | "admin" | "head" | "cochair" | "notes";
export type Rank = "head" | "cochair" | "notes";
export const GIVEN: Rank[] = ["head", "cochair", "notes"];

// Copies kept before roles (and older database rows) said "chair": that was a Co-Chair's place.
export const asRole = (r: string | null | undefined, owner = false): ChamberRole =>
  owner ? "owner" : r === "admin" || r === "head" || r === "cochair" || r === "notes" ? r : r === "owner" ? "owner" : "cochair";
export const rankOf = (r: ChamberRole): Rank => (r === "owner" || r === "admin" || r === "head" ? "head" : r);

export const ROLE_NAME: Record<ChamberRole, string> = { owner: "Head Chair", admin: "Admin", head: "Head Chair", cochair: "Co-Chair", notes: "Note-Passer" };
export const ROLE_NOTE: Record<ChamberRole, string> = {
  owner: "Shared this committee",
  admin: "Collex site admin, not one of the 10 places",
  head: "Can do everything",
  cochair: "Can do everything but end the committee",
  notes: "Can open the display",
};
export const END_WHY = "Only a Head Chair can end the committee";

// The rank of whoever has the console open, for the few controls deep in it that depend on it.
export const RankCtx = createContext<Rank>("head");
