/* What the chair says aloud at each moment of a committee, and the one rule worth remembering there. Evatt's lines and
   rules follow UN Youth Australia's Evatt Competition Regulations (Rules of Procedure) and its Debate Cheat Sheet; the
   other procedures get the same moments in plain committee wording. Kept short: a line to read out, and one note. */
import * as ch from "./chamber";
import type { Chamber, Role } from "./chamber";

export type Tip = { say: string | null; note: string | null };

const tip = (say: string | null, note: string | null = null): Tip => ({ say, note });

export function chairTip(c: Chamber): Tip | null {
  const evatt = !c.tr;
  const name = (id: string | null | undefined) => (id ? ch.nameOf(c, id) : "");
  const call = (id: string | null | undefined, why = "") => `The Chair calls upon the delegate for ${name(id)}${why}.`;
  const sp = c.speech;

  if (c.reply) return tip(`The delegate for ${name(c.reply.by)} has the floor for a right of reply${c.reply.to ? ` to ${name(c.reply.to)}` : ""}.`);

  if (sp) {
    if (sp.phase === "speech") {
      const why: Partial<Record<Role, string>> = {
        proposer: " to propose the resolution", seconder: " to second the resolution", opposer: " to speak against the resolution",
        amender: " to speak to their amendment", statement: " for their opening statement", closer: " for the right of reply",
      };
      const note = !evatt ? null
        : sp.role === "proposer" ? "Two minutes. The proposer can only yield to the Chair."
        : sp.role === "seconder" ? "Once the seconder begins, the speakers’ list opens: states send a note with their stance."
        : sp.role === "opposer" ? "A caucus follows this speech."
        : sp.role === "closer" ? "No Points of Information on the right of reply. The vote follows."
        : "Two minutes. Each state speaks once on the resolution, unless it changes stance.";
      return tip(call(sp.who, why[sp.role] ?? ""), note);
    }
    if (sp.phase === "ask") return tip(`The delegate for ${name(sp.asker)}, your point.`, evatt ? "A single, brief question. The speaker may ask for it to be rephrased." : "A single question.");
    if (sp.phase === "answer") return tip(`The delegate for ${name(sp.who)}, your reply.`, evatt ? "Either delegate may answer, but only one on each point." : null);
    if (ch.takingPoints(sp)) return tip("Are there any Points of Information?", evatt ? "One or two points is usual. The Chair decides how many." : null);
    return tip(`Thank you, delegate for ${name(sp.who)}. How do you yield the floor?`,
      evatt && (sp.role === "proposer" || sp.role === "seconder") ? "The proposer and seconder can only yield to the Chair." : null);
  }

  if (c.explain) {
    const w = c.explain.who;
    return w ? tip(`The delegate for ${name(w.id)} may explain their vote.`, `Up to ${ch.EXPLAIN_SECS} seconds.`)
      : tip(null, `States that voted with rights may each explain their vote, for up to ${ch.EXPLAIN_SECS} seconds.`);
  }

  if (c.step === "amend" && c.amend) {
    const a = c.amendments.find((x) => x.id === c.amend!.id);
    switch (c.amend.stage) {
      case "read": return tip(`The Chair will now read the amendment from ${name(a?.by)}.`, evatt ? "Read it a few times. A complex one can be explained in up to 30 seconds." : null);
      case "ask": return tip("We now vote on whether to debate this amendment. All those in favour?", evatt ? "Simple majority. If it fails, go straight to the vote on the amendment." : null);
      case "vote": return tip("We now vote on the amendment. All those in favour?", evatt ? "Simple majority. Pass or fail, debate on the resolution resumes where it was." : null);
      default: {
        const nx = ch.nextCandidate(c);
        if (!c.debate.run.length) return tip(call(a?.by, " to speak to their amendment"), evatt ? "No right of reply on an amendment." : null);
        return nx ? tip(call(nx.id)) : tip("Are there any states wishing to speak on this amendment?");
      }
    }
  }
  if (c.poll) return tip(`We now vote on ${c.poll.kind === "motion" ? "the motion" : "this"}. All those in favour?`, "Then those against, then those abstaining.");

  switch (c.step) {
    case "welcome": return tip(`Welcome to ${c.name}.${c.topic ? ` Today’s resolution is on ${c.topic}.` : ""}`, evatt ? "Delegates speak as their state: “the delegate for Australia”." : null);
    case "roll": return tip("When your state is called, please answer “present” or “present and voting”.", "A state present and voting cannot abstain on the resolution.");
    case "pick": return evatt ? tip("Would a state in favour of the resolution like to propose it? And another to second it?", "Two different states, both in favour.") : null;
    case "proposer": return tip(call(c.roles.proposer, " to propose the resolution"));
    case "seconder": return tip(call(c.roles.seconder, " to second the resolution"));
    case "opposer": return tip(call(c.roles.opposer, " to speak against the resolution"));
    case "caucus": {
      const k = c.tr?.cauc;
      if (k?.kind === "mod") return tip(`We now move into a moderated caucus${k.topic ? ` on ${k.topic}` : ""}.`);
      const mins = c.timer ? Math.round(c.timer.total / 60000) : 0;
      return tip(`We now move into a${mins ? ` ${mins}-minute` : "n"} ${k?.kind === "final" ? "final unmoderated" : k ? "unmoderated" : ""} caucus. Delegates may leave their seats.`.replace(/ {2,}/g, " "),
        evatt ? "Debate stops, and the negotiation chamber is closed." : null);
    }
    case "statements": {
      const n = ch.nextStatement(c);
      return n ? tip(call(n, " for their opening statement")) : null;
    }
    case "general": case "floor": {
      const n = ch.nextCandidate(c);
      if (n) return tip(call(n.id), evatt ? "Alternate for and against, unless a state has yielded." : null);
      const w = ch.waitingAmendments(c)[0];
      if (evatt && w) return tip(`The Chair will now entertain an amendment from ${name(w.by)}.`, "Take the most relevant first: more co-sponsors, bigger effect.");
      return c.step === "floor" ? tip("Are there any states wishing to speak? Send a note to the Chair with your stance.") : null;
    }
    case "closing":
      return evatt ? tip("Debate is now closed.", "The proposer gives the right of reply, or hands it to a state in favour. Notes stop.") : tip("Debate is now closed.");
    case "vote":
      return tip("We now move into a roll-call vote on the resolution. Answer for, against or abstain when your state is called.",
        evatt ? "It passes with three-fifths of all states, and no permanent member against." : null);
    case "closed":
      return c.outcome ? tip(`The resolution ${c.outcome.passed ? "passes" : "does not pass"}, with ${c.outcome.yes} for, ${c.outcome.no} against and ${c.outcome.abstain} abstaining.`) : null;
    default: return null;
  }
}
