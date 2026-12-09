/* What the chair says aloud at each moment of a committee: one line to read out, and nothing else. Evatt's lines follow
   UN Youth Australia's Evatt Competition Regulations (Rules of Procedure) and its Debate Cheat Sheet; the other
   procedures get the same moments in plain committee wording. A state is always "the delegation of" it. */
import * as ch from "./chamber";
import type { Chamber, Role } from "./chamber";

/** One piece of the script: words to read out (`say`, ruled at the left), or what the chair does between them (`do`). */
export type Part = { say: string } | { do: string };
export type Tip = { say: string | null; note: string | null; parts?: Part[] };

const tip = (say: string | null): Tip => ({ say, note: null });
/** A script in pieces, read out in turn: a vote by placards, a roll call. */
const pieces = (parts: Part[]): Tip => ({ say: parts.map((x) => ("say" in x ? x.say : "")).filter(Boolean).join(" "), note: null, parts });
/** A vote by placards: each side raises them in turn, and the chair counts between. */
const placards = (open: string, yes: string, no: string): Tip => pieces([
  { say: `${open} ${yes}, please raise your placards now.` },
  { do: "Count the placards and add them to For." },
  { say: `${no}, please raise your placards now.` },
  { do: "Add them to Against." },
  { say: "Delegations abstaining, please raise your placards now." },
  { do: "Add them to Abstain, then record the result." },
]);

/** A speaking time as it is said aloud: "2 minutes", "1 minute 30 seconds", "45 seconds". */
export function spoken(ms: number): string {
  const secs = Math.max(0, Math.round(ms / 1000));
  const m = Math.floor(secs / 60), s = secs % 60;
  const unit = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;
  return [m ? unit(m, "minute") : "", s || !m ? unit(s, "second") : ""].filter(Boolean).join(" ");
}

export function chairTip(c: Chamber): Tip | null {
  const evatt = !c.tr;
  const name = (id: string | null | undefined) => (id ? ch.nameOf(c, id) : "");
  // A state another has yielded to is called as such: "…the delegation of Brazil, to whom the delegation of Fiji has yielded its time, to speak …".
  const pend = ch.pendingYield(c);
  const call = (id: string | null | undefined, why = "") => `The Chair calls upon the delegation of ${name(id)}${id && pend?.id === id && pend.from ? `, to whom the delegation of ${name(pend.from)} has yielded its time${why ? "," : ""}` : ""}${why}.`;
  const sp = c.speech;
  // Every call and every speech says which side, and on what: "to speak in favour of the resolution", "against the amendment".
  const what = c.step === "amend" ? "amendment" : ch.resNoun(c).toLowerCase();
  const stance = (side: ch.Side) => ` to speak ${side === "for" ? "in favour of" : "against"} the ${what}`;
  const onSide = (x: { side: ch.Side; stance?: boolean }) => (ch.sided(c) || x.stance ? stance(x.side) : "");

  // Whenever a clock is about to run, the line gives the time: "you have 30 seconds on the floor to …, starting now."
  const onFloor = (ms: number | undefined, what = "") => (ms ? `you have ${spoken(ms)} on the floor${what}, starting now.` : `you have the floor${what}.`);
  if (c.reply) return tip(`Delegation of ${name(c.reply.by)}, ${onFloor(c.reply.timer?.total, ` for a right of reply${c.reply.to ? ` to the delegation of ${name(c.reply.to)}` : ""}`)}`);

  if (sp) {
    if (sp.phase === "speech") {
      const sided = sp.role === "proposer" || sp.role === "seconder" || sp.role === "opposer" || sp.role === "amender" || (sp.role === "speaker" && (ch.sided(c) || sp.stance));
      const time = ` ${onFloor(c.timer?.total, sided ? stance(sp.side) : "")}`;
      // The seconder's speech opens the speakers' list: from here states pass notes to the Chair and may negotiate.
      const open = evatt && sp.role === "seconder" ? " Note passing and the negotiation chamber are now open." : "";
      // A state yielded to hears whose time it is: "the delegation of Fiji has yielded its time to you, so you have …".
      if (sp.from) return tip(`Delegation of ${name(sp.who)}, the delegation of ${name(sp.from)} has yielded its time to you, so${time}${open}`);
      return tip(`Delegation of ${name(sp.who)},${time}${open}`);
    }
    if (sp.phase === "ask") return tip(`Thank you, delegation of ${name(sp.asker)}. ${onFloor(c.timer?.total, ` to ask the delegation of ${name(sp.who)} a POI`).replace(/^y/, "Y")}`);
    if (sp.phase === "answer") return tip(`Delegation of ${name(sp.who)}, ${onFloor(c.timer?.total, " to reply")}`);
    // After a point has been answered, the speaker is asked how they yield before anyone else is invited to ask.
    if (ch.takingPoints(sp) && sp.pois > 0) return tip(`Thank you. Delegation of ${name(sp.who)}, how would you like to yield?`);
    if (ch.takingPoints(sp)) return tip(`Any delegations wishing to ask the delegation of ${name(sp.who)} a POI, please raise your placards now.`);
    return tip(`Thank you, delegation of ${name(sp.who)}. How would you like to yield?`);
  }

  if (c.explain) {
    const w = c.explain.who;
    return tip(w ? `Delegation of ${name(w.id)}, ${onFloor(c.timer?.total, " to explain your vote")}` : "Delegations that voted with rights may now explain their vote.");
  }

  if (c.step === "amend" && c.amend) {
    const a = c.amendments.find((x) => x.id === c.amend!.id);
    switch (c.amend.stage) {
      case "read": return tip(`The Chair will now read the amendment from the delegation of ${name(a?.by)}.`);
      case "ask": return placards("We now vote on whether to debate this amendment.", "Delegations voting to debate this amendment", "Delegations voting against debating it");
      case "vote": return placards("We now vote on the amendment.", "Delegations voting for this amendment", "Delegations voting against this amendment");
      default: {
        const nx = ch.nextCandidate(c);
        if (!c.debate.run.length) return tip(call(a?.by, " to speak to their amendment"));
        return tip(nx ? call(nx.id, onSide(nx)) : "Are there any delegations wishing to speak on this amendment? If so, please add yourselves to the speakers’ list by sending a note to the Chair or raising your placards now.");
      }
    }
  }
  if (c.poll) return c.poll.kind === "motion"
    ? placards("We now vote on the motion.", "Delegations voting for the motion", "Delegations voting against the motion")
    : placards("We now vote on this amendment to the amendment.", "Delegations voting for it", "Delegations voting against it");

  const roles: Partial<Record<Role, string>> = { proposer: " to propose the resolution", seconder: " to second the resolution", opposer: " to speak against the resolution" };
  switch (c.step) {
    case "welcome": return tip(`This committee is now in session. Welcome to ${c.name}.${c.topic ? ` Today’s resolution is on ${c.topic}.` : ""}`);
    case "roll": return pieces([
      { say: "When your state is called, please answer “present” or “present and voting”." },
      { do: "Present and voting: the state must vote For or Against the resolution, and can’t abstain. Present: it may abstain." },
    ]);
    case "pick":
      if (!evatt) return null;
      return tip(!c.roles.proposer ? "I’d like to call a state to propose the resolution."
        : !c.roles.seconder ? "I’d like to call a state to second the resolution."
        : "I’d like a state to oppose the resolution.");
    case "proposer": case "seconder": case "opposer": return tip(call(c.roles[c.step], roles[c.step]));
    case "caucus": {
      const k = c.tr?.cauc;
      if (k?.kind === "mod") return tip(`We now move into a moderated caucus${k.topic ? ` on ${k.topic}` : ""}.`);
      // The length as it stands, so +15s or -15s reads out too: "a 4-minute caucus", or "a caucus of 3 minutes and 45 seconds".
      const secs = c.timer ? Math.round(c.timer.total / 1000) : 0;
      const mins = Math.floor(secs / 60), rest = secs % 60;
      const unit = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;
      const kind = k?.kind === "final" ? "final unmoderated " : k ? "unmoderated " : "";
      const what = !secs ? `${kind}caucus` : !rest ? `${mins}-minute ${kind}caucus`
        : `${kind}caucus of ${mins ? `${unit(mins, "minute")} and ` : ""}${unit(rest, "second")}`;
      return tip(`We now move into a ${what}.`.replace(/ a (?=[aeiou]|8|11-|18-)/, " an ")
        + (evatt ? " The negotiation chamber is recalled, and delegates may leave their seats." : " Delegates may leave their seats.")
        + " Please gather signatories for your amendments and send them in.");
    }
    case "statements": {
      const n = ch.nextStatement(c);
      return n ? tip(call(n, " for their opening statement")) : null;
    }
    case "general": case "floor": {
      // An amendment's result stays on the stage until the chair goes back to the list: the script reads it out first.
      const r = c.result;
      if (c.step === "floor" && r?.kind === "amendment") {
        const who = (b: ch.Ballot) => (r.ballots ? Object.entries(r.ballots).filter(([, v]) => v === b).map(([id]) => name(id)).filter(Boolean).sort() : []);
        const listed = r.ballots ? ([["In favour", who("for")], ["Against", who("against")], ["Abstaining", who("abstain")]] as const)
          .filter(([, xs]) => xs.length).map(([l, xs]) => ` ${l}: ${xs.join(", ")}.`).join("") : "";
        return tip(`With ${r.yes} in favour, ${r.no} against and ${r.abstain} abstaining, this amendment ${r.passed ? "passes" : "fails"}.${listed}`
          + (r.passed ? " Please make the relevant changes to your resolution." : " The resolution stands as it was.")
          + " We now return to the general speakers’ list.");
      }
      const n = ch.nextCandidate(c);
      if (n) return tip(call(n.id, onSide(n)));
      const w = ch.waitingAmendments(c)[0];
      if (evatt && w) return tip(`The Chair will now entertain an amendment from the delegation of ${name(w.by)}.`);
      return c.step === "floor"
        ? tip("The Chair would look favourably upon amendments and further speakers. Send a note to the Chair, or raise your placards now to be added to the speakers’ list.")
        : null;
    }
    case "closing": {
      // Each of the three is called by their part in the debate, then by name.
      const nx = ch.closingRoles(c).find((r) => !c.closers.includes(r.id));
      const lead = c.closers.length ? "" : "Debate is now closed. ";
      return tip(nx ? `${lead}I call upon the ${ch.roleName(c, nx.role).toLowerCase()}, the delegation of ${name(nx.id)}, to give their closing speech.` : "That concludes the closing speeches. We now move to the vote.");
    }
    case "vote": return pieces([
      { say: "We now move into a roll-call vote on the resolution. When your state is called, please answer for, against or abstain." },
      { do: "Read out each state in turn and mark its answer." },
      { say: "Every state has now answered. The voting is closed." },
      { do: "Record the result." },
    ]);
    case "closed":
      return c.outcome ? tip(`The resolution ${c.outcome.passed ? "passes" : "does not pass"}, with ${c.outcome.yes} for, ${c.outcome.no} against and ${c.outcome.abstain} abstaining.${c.outcome.passed ? " Clapping is an order." : ""}`) : null;
    default: return null;
  }
}
