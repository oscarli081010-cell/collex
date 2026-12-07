"use client";

import { todayInSydney } from "@/lib/conferences";
import { useConferences } from "@/components/ConferencesContext";
import ConferenceCard from "@/components/conferences/ConferenceCard";
import g from "@/components/conferences/conferences.module.css";

// The next four conferences, as the same cards Browse shows, from the same list the calendar uses.
export default function NextUp() {
  const today = todayInSydney();
  const next = useConferences().filter((c) => c.startDate && (c.endDate ?? c.startDate) >= today).slice(0, 4);
  if (!next.length) return null;
  return (
    <ul className={g.grid}>
      {next.map((c) => <li key={c.id}><ConferenceCard c={c} today={today} /></li>)}
    </ul>
  );
}
