// Checks shared by evatt.test.mts, trinity.test.mts and standard.test.mts: attendance changed after the roll call, a
// right of reply at any point, and the chair's notes. Each procedure runs the same checks on a committee of its own.
import assert from "node:assert/strict";
import * as ch from "./chamber.ts";

const T0 = 5_000_000;
const json = <T,>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

/** A committee of this procedure taken through the opening to the debate on a resolution, everyone marked Present. */
export function toFloor(c0: ch.Chamber): ch.Chamber {
  const [a, b, d] = c0.delegates.map((x) => x.id);
  let c = ch.beginDebate(ch.markAllRoll(ch.startRoll(c0), "present"));
  if (c.tr) {
    c = ch.endStatements(c);
    if (!ch.drafts(c).length) c = c.style ? ch.addDraft(c, "kit-doc", "Kit Draft") : ch.setAgenda(c, 0, "Kit Resolution");
    c = ch.introduceDraft(c, ch.drafts(c)[0].id);
  }
  assert.equal(c.step, "pick");
  c = ch.startSpeeches(ch.pickRole(ch.pickRole(ch.pickRole(c, "proposer", a), "seconder", b), "opposer", d));
  for (const [call, who] of [[ch.callProposer, a], [ch.callSeconder, b], [ch.callOpposer, d]] as const) {
    c = ch.yieldToChair(ch.endSpeech(call(c), T0, who), who, 0);
  }
  assert.equal(c.step, "caucus");
  c = ch.endCaucus(c);
  assert.equal(c.step, "floor");
  return c;
}

/** `make` gives a fresh committee of one procedure before its roll call, with at least eight states. */
export function checkFeatures(make: () => ch.Chamber, label: string): number {
  let n = 0;
  const ok = (v: unknown, m: string) => { n++; assert.ok(v, `${label}: ${m}`); };
  const eq = (x: unknown, y: unknown, m: string) => { n++; assert.deepEqual(x, y, `${label}: ${m}`); };
  const floor = toFloor(make());
  const [A, , C, D, E, F] = floor.delegates.map((x) => x.id);
  const name = (id: string) => ch.nameOf(floor, id);
  const speak = (c: ch.Chamber, who: string, at = T0) => ch.startTimer(ch.callSpeaker(ch.addToList(c, who, "for"), who, "for"), at);
  const members = floor.delegates.length;

  /* ---------- the speaking order: the console's numbers and the display's strip agree with who is called ---------- */
  {
    let c = floor;
    for (const [who, side] of [[A, "for"], [C, "for"], [D, "against"], [E, "for"], [F, "against"]] as const) c = ch.addToList(c, who, side);
    const order = ch.speakingOrder(c);
    eq(order.length, c.debate.list.length, "everyone on the list has a place in the order");
    eq(order[0]?.id, ch.nextCandidate(c)?.id, "the head of the order is the next to be called");
    for (const x of order) { // calling each in turn follows the order exactly
      const nx = ch.nextCandidate(c);
      if (!nx) break;
      eq(nx.id, x.id, "the order is the order states are called in");
      c = ch.yieldToChair(ch.endSpeech(ch.callSpeaker(c, nx.id, nx.side), T0, nx.id), nx.id, 0);
    }
  }

  /* ---------- attendance, changed after the roll call ---------- */
  {
    ok(ch.rollOpen(floor), "the roll can be changed during the debate");
    let c = ch.markRoll(floor, E, "absent");
    eq(c.roll[E], "absent", "a state is marked absent mid-debate");
    ok(c.log.at(-1)!.text.includes(`${name(E)} marked absent`), "and the change is minuted");
    eq(ch.present(c), members - 1, "one fewer present");
    eq(ch.rollCount(c).absent, 1, "the counts follow");
    ok(!ch.canAdd(c, E, "for"), "an absent state can't join the speakers' list");
    eq(ch.markRoll(c, E, "absent"), c, "marking it the same again changes nothing");
    eq(ch.markRoll(c, "nobody", "present"), c, "a state that isn't in the committee is refused");
    // A late arrival: back in, and counted at once.
    c = ch.markRoll(c, E, "voting");
    eq(ch.present(c), members, "a late arrival is counted present");
    ok(ch.canAdd(c, E, "for"), "and can join the speakers' list");
    ok(c.log.at(-1)!.text.includes(`${name(E)} marked present & voting`), "the arrival is minuted");
    // What a majority is: Evatt's is of the member states, so attendance doesn't move it; Standard's follows who is here.
    const away = ch.markRoll(ch.markRoll(floor, E, "absent"), F, "absent");
    eq(ch.needed(away.delegates.length), ch.needed(members), "Evatt's three-fifths is of the members, present or not");
    if (floor.style) {
      eq(ch.motionNeeds(away, "mod"), Math.floor((members - 2) / 2) + 1, "a motion's majority is of the states present");
      eq(ch.motionNeeds(ch.markRoll(away, E, "present"), "mod"), Math.floor((members - 1) / 2) + 1, "and rises when one arrives late");
      eq(ch.quorum(away, "vote").present, members - 2, "quorum counts the states present");
    } else eq(ch.motionNeeds(away, "mod"), null, "no fixed majority here: more For than Against carries");

    // On the speakers' list when marked absent: it comes off, and isn't called.
    c = ch.addToList(ch.addToList(floor, E, "for"), F, "against");
    c = ch.markRoll(c, E, "absent");
    eq(c.debate.list.map((x) => x.id), [F], "an absent state comes off the speakers' list");
    eq(ch.nextCandidate(c)?.id, F, "so the next speaker is someone who is here");

    // Marked absent while it is speaking: the speech is the chair's to end. Nothing is stuck, and it is still recorded.
    c = speak(floor, E);
    const mid = ch.markRoll(c, E, "absent");
    eq(mid.speech?.who, E, "a state marked absent mid-speech still has the floor until the chair ends the speech");
    ok(ch.running(mid.timer), "its clock is untouched");
    let done = ch.endSpeech(mid, T0 + 20_000, E);
    eq(done.stats.at(-1), { ...done.stats.at(-1)!, who: E, kind: "speaker", secs: 20 }, "the speech is recorded as it was");
    done = ch.yieldToChair(done, E, 0);
    eq(done.speech, null, "and the floor is free again");
    ok(!ch.canAdd(done, E, "for"), "the absent state can't be listed again until it is back");

    // A state asking a Point of Information is marked absent: the point can still be finished or cancelled.
    c = ch.yieldToPoints(ch.endSpeech(speak(floor, E), T0 + 10_000, E), E);
    c = ch.askPoi(c, F, E, 0);
    const gone = ch.markRoll(c, F, "absent");
    eq(gone.speech?.phase, "ask", "the point in hand stays");
    eq(ch.backPhase(gone, E, 0).speech?.phase, "after", "and can be cancelled");
    eq(ch.donePoi(ch.answerPoi(gone, E, F, 0, T0 + 20_000), E, F, 0, T0 + 30_000).speech?.pois, 1, "or finished");
    eq(ch.askPoi(ch.backPhase(gone, E, 0), F, E, 0).speech?.phase, "ask", "the chair may still take a point from it (the chair's call)");

    // A role-holder marked absent: the closing isn't stuck on it.
    c = ch.closeDebate(ch.markRoll(floor, A, "absent"));
    eq(c.step, "closing", "the debate closes with the proposer away");
    eq(ch.startVote(c).step, "vote", "and the vote can be taken without its closing speech");

    // During a vote the roll is closed: on the resolution, and on an amendment or motion.
    const vote = ch.startVote(ch.closeDebate(floor));
    eq(vote.step, "vote", "at the vote");
    ok(!ch.rollOpen(vote), "the roll is closed during the vote on the resolution");
    eq(ch.markRoll(vote, E, "absent"), vote, "so a state can't be marked absent with its ballot open");
    eq(ch.markAllRoll(vote, "present"), vote, "nor everyone at once");
    const poll = ch.amendAsk(ch.entertain(ch.submitAmendment(floor, "kit-am", A, "1", "Add a clause", []), "kit-am"), "kit-am");
    ok(!!poll.poll && !ch.rollOpen(poll), "the roll is closed during a placard vote");
    eq(ch.markRoll(poll, E, "absent"), poll, "and a change then is refused");

    // Who may vote: an absent state has no ballot, and the count doesn't wait for it.
    let v = ch.startVote(ch.closeDebate(ch.markRoll(floor, E, "absent")));
    eq(ch.cast(v, E, "for"), v, "an absent state can't vote");
    for (const d of v.delegates) if (d.id !== E) v = ch.cast(v, d.id, d.id === F ? "against" : "for");
    eq(ch.count(v), { yes: members - 2, no: 1, abstain: 0, left: 0 }, "the count is of the states present");
    const closed = ch.finishVote(v);
    eq(closed.step, "closed", "the result is recorded without the absent state");
    // It arrives after the result: the roll can change again, and if the vote is reopened it must vote before a new result.
    const late = ch.markRoll(closed, E, "voting");
    eq(late.roll[E], "voting", "after the result the roll can be changed again");
    const again = ch.reopenVote(late);
    eq(ch.count(again).left, 1, "a late arrival is owed a vote if the vote is reopened");
    eq(ch.finishVote(again), again, "the result waits for it");
    eq(ch.cast(again, E, "abstain"), again, "Present & Voting can't abstain");
    eq(ch.finishVote(ch.cast(again, E, "against")).outcome?.no, 2, "its vote counts");
    // A state that voted, then left before the vote was reopened: its ballot no longer counts.
    const left = ch.reopenVote(ch.markRoll(closed, F, "absent"));
    eq(ch.count(left), { yes: members - 2, no: 0, abstain: 0, left: 0 }, "a state marked absent after voting isn't counted when the vote is reopened");
    eq(ch.finishVote(left).outcome?.no, 0, "and the new result leaves it out");
  }

  /* ---------- right of reply ---------- */
  {
    const sp = speak(floor, E); // E speaks, clock running from T0
    const total = sp.timer!.total;
    const at = T0 + 30_000;
    let r = ch.startReply(sp, F, E, at);
    eq(r.reply?.by, F, "a right of reply is given during a speech"); eq(r.reply?.to, E, "to the speaker");
    eq(r.reply!.timer, { label: `${name(F)} replies`, total: ch.REPLY_SECS * 1000, endsAt: null, left: ch.REPLY_SECS * 1000 }, "with its own clock, ready to start");
    eq(r.timer, { ...sp.timer!, endsAt: null, left: total - 30_000 }, "the speech's clock is paused where it stood");
    eq(r.speech, sp.speech, "the speech itself is untouched");
    ok(r.log.at(-1)!.text === `Right of reply: ${name(F)}, to ${name(E)}`, "it is minuted");
    eq(ch.startReply(r, C, null, at), r, "one right of reply at a time");
    ok(ch.replyBlock(r), "and the console can say why");
    const paused = r.timer;
    // The timer buttons work the reply's clock; the speech's stays put.
    r = ch.startTimer(r, at);
    ok(ch.running(r.reply!.timer) && !ch.running(r.timer), "Start runs the reply's clock, not the speech's");
    eq(r.timer, paused, "the speech's clock hasn't moved");
    const p = ch.pauseTimer(r, at + 5_000);
    eq(p.reply!.timer.left, ch.REPLY_SECS * 1000 - 5_000, "Pause stops the reply's clock");
    eq(ch.startTimer(p, at + 9_000).reply!.timer.endsAt, at + 9_000 + ch.REPLY_SECS * 1000 - 5_000, "and Start carries on from there");
    eq(ch.nudgeTimer(p, 15, at + 5_000).reply!.timer.left, ch.REPLY_SECS * 1000 + 10_000, "+15s adds to the reply");
    eq(ch.resetTimer(p).reply!.timer.left, ch.REPLY_SECS * 1000, "Reset resets the reply");
    eq(ch.nudgeTimer(p, 15, at + 5_000).timer, paused, "none of them touch the speech's clock");
    eq(ch.overrun(r, at + 60_000), r, "a reply running over takes nothing from anything else");
    // Over time: the reply's clock runs on past 0:00 like any other.
    eq(ch.timerText(r.reply!.timer, at + (ch.REPLY_SECS + 3) * 1000), "+0:03", "a reply shows its overtime");
    // Finished: minuted, recorded with its time, and the speech's clock exactly as it was left.
    const fin = ch.finishReply(r, null, at + 12_000);
    eq(fin.reply, undefined, "the reply is over");
    eq(fin.timer, paused, "the interrupted clock is exactly as it was");
    eq(fin.stats.at(-1), { ...fin.stats.at(-1)!, who: F, kind: "right", secs: 12, with: E, at: at + 12_000 }, "the reply is recorded for the analytics, with its seconds");
    eq(ch.STAT_LABEL.right, "Right of Reply", "under its own name, not as a Point of Information answered");
    eq(ch.summary(fin).find((x) => x.id === F)!.answered, 0, "so it doesn't count as a Point of Information answered");
    eq(ch.summary(fin).find((x) => x.id === F)!.secs, 12, "its time counts as that state's speaking time");
    ok(fin.log.at(-1)!.text === `Right of reply by ${name(F)} finished (0:12)`, "and minuted with its length");
    eq(ch.startTimer(fin, at + 40_000).timer!.endsAt, at + 40_000 + total - 30_000, "the speech carries on with all the time it had");
    eq(ch.finishReply(fin), fin, "finishing twice changes nothing");
    // Ended early, before the clock was ever started: nothing breaks.
    eq(ch.finishReply(ch.startReply(sp, F, E, at), null, at + 2_000).stats.at(-1)!.secs, 0, "a reply ended before its clock started is recorded with no time");
    // Cancelled: nothing recorded.
    const can = ch.cancelReply(r);
    eq(can.reply, undefined, "a reply given by mistake can be cancelled");
    eq(can.stats, sp.stats, "with nothing recorded");
    eq(can.timer, paused, "and the clock as it was");
    ok(can.log.at(-1)!.text.includes("cancelled"), "the cancellation is minuted");
    eq(ch.cancelReply(can), can, "cancelling twice changes nothing");

    // The time: the committee's setting, or the chair's choice for this reply.
    eq(ch.timeOf(floor, "reply"), ch.REPLY_SECS, "20 seconds unless set");
    eq(ch.startReply(ch.setTime(sp, "reply", 45), F, E, at).reply!.timer.total, 45_000, "the committee's own time for a reply");
    eq(ch.startReply(sp, F, E, at, 60).reply!.timer.total, 60_000, "or the time the chair picks");
    eq(ch.startReply(sp, F, E, at, 3), sp, "a time too short is refused");
    eq(ch.timeOf(ch.resetTimes(ch.setTime(floor, "reply", 45)), "reply"), ch.REPLY_SECS, "the standard times put it back");
    eq(ch.timeOf(ch.setAllSpeeches(floor, 75), "reply"), ch.REPLY_SECS, "one time for every speech leaves the reply's alone");

    // Refused cleanly.
    eq(ch.startReply(sp, E, E, at), sp, "a state can't reply to itself");
    eq(ch.startReply(sp, "nobody", E, at), sp, "nor a state that isn't here");
    eq(ch.startReply(sp, F, "nobody", at), sp, "nor to one");
    const vote = ch.startVote(ch.closeDebate(floor));
    eq(ch.startReply(vote, F, null, at), vote, "no right of reply during the vote on the resolution");
    ok(ch.replyBlock(vote) === "Not during a vote.", "with the reason");
    const poll = ch.amendAsk(ch.entertain(ch.submitAmendment(floor, "kit-am2", A, "1", "Add a clause", []), "kit-am2"), "kit-am2");
    eq(ch.startReply(poll, F, null, at), poll, "nor during a placard vote");
    const fresh = make();
    eq(ch.startReply(fresh, F, null, at), fresh, "nor before the debate");
    const rolling = ch.startRoll(fresh); // once: two calls a millisecond apart log different times
    eq(ch.startReply(rolling, F, null, at), rolling, "nor during the roll call");

    // In the gap after a speech: the reply defaults to whoever just spoke, and there may be no clock underneath.
    eq(ch.lastSpeaker(sp), E, "the state speaking");
    const after = ch.endSpeech(sp, at, E);
    eq(ch.lastSpeaker(after), E, "the state choosing how to yield");
    const gap = ch.yieldToChair(after, E, 0);
    eq(gap.timer, null, "after the speech there is no clock");
    eq(ch.lastSpeaker(gap), E, "the state that just spoke");
    const gr = ch.startTimer(ch.startReply(gap, F, ch.lastSpeaker(gap), at), at);
    ok(ch.running(gr.reply!.timer), "a reply in the gap runs its own clock");
    eq(ch.finishReply(gr, null, at + 20_000).timer, null, "and leaves no clock behind");
    const ar = ch.startReply(after, F, E, at);
    eq(ar.speech, after.speech, "between the speech and the yield, the speaker's turn is untouched");
    eq(ch.yieldToChair(ch.finishReply(ar, null, at + 5_000), E, 0).speech, null, "and carries on after the reply");

    // Points of Information in progress: the question's clock waits, and the point carries on after.
    let q = ch.askPoi(ch.yieldToPoints(after, E), C, E, 0);
    q = ch.startTimer(q, at);
    const qr = ch.startTimer(ch.startReply(q, F, E, at + 10_000), at + 10_000);
    eq(qr.timer!.left, q.timer!.total - 10_000, "the question's clock is paused with what it had left");
    eq(qr.speech, q.speech, "the point is where it was");
    const qf = ch.finishReply(qr, null, at + 30_000);
    const ans = ch.answerPoi(qf, E, C, 0, at + 30_000);
    eq(ans.stats.at(-1), { ...ans.stats.at(-1)!, who: C, kind: "poi", secs: 10 }, "the question is recorded with its own time, not the reply's");
    eq(ans.speech?.phase, "answer", "and the speaker answers");

    // Something else done while the reply is still up acts on the right clock, and the reply stays until it is finished.
    const ended = ch.endSpeech(r, at + 8_000, E);
    eq(ended.stats.at(-1), { ...ended.stats.at(-1)!, who: E, kind: "speaker", secs: 30 }, "a speech ended under a reply is recorded with the speech's own time");
    eq(ended.reply?.by, F, "the reply is still being heard");
    eq(ended.reply!.timer, r.reply!.timer, "and its clock is still running");
    eq(ch.finishReply(ended, null, at + 12_000).speech?.phase, "after", "and finishing it leaves the speech where the chair put it");

    // Back (undo).
    const kept = ch.remember(sp, ch.startReply(sp, F, E, at), "me");
    eq(ch.backWhat(kept), `Right of reply: ${name(F)}, to ${name(E)}`, "Back says what it would undo");
    const undone = ch.goBack(ch.startTimer(kept, at), at + 20_000, "me");
    eq(undone.reply, undefined, "Back takes the reply away");
    eq(undone.timer, { ...sp.timer!, endsAt: null, left: total - 30_000 }, "and the speech has the time it had when the reply began, not 20 seconds less");
    eq(undone.stats, sp.stats, "nothing is recorded");
    const kept2 = ch.remember(kept, ch.finishReply(ch.startTimer(kept, at), null, at + 10_000), "me");
    const redo = ch.goBack(kept2, at + 15_000, "me");
    eq(redo.reply?.by, F, "Back over the end of a reply brings it back");
    ok(!ch.running(redo.reply!.timer), "with its clock stopped");
    eq(redo.stats, kept.stats, "and takes its record out of the analytics");
    eq(redo.timer, kept.timer, "the speech's clock still waits");

    // A caucus (the committee's timer is the caucus's): paused, and kept.
    const cau = ch.startTimer(ch.callCaucus(floor, 120), T0);
    eq(cau.step, "caucus", "in a caucus");
    const cr = ch.startTimer(ch.startReply(cau, F, null, T0 + 40_000), T0 + 40_000);
    eq(cr.timer, { ...cau.timer!, endsAt: null, left: 80_000 }, "a caucus's clock waits during a reply");
    eq(ch.finishReply(cr, null, T0 + 55_000).timer, cr.timer, "and is as it was after");
    eq(ch.endCaucus(ch.finishReply(cr, null, T0 + 55_000)).step, "floor", "the caucus then ends as usual");

    // A moderated caucus's shared clock stops with its speaker's and stays stopped for the reply.
    if (floor.tr) {
      let m = ch.callSpeaker(ch.addToList(ch.callMod(floor, "Drones", 300, 60), E, "for"), E, "for");
      m = ch.startTimer(m, T0);
      ok(ch.running(m.tr!.cauc!.clock), "the caucus's own clock runs with its speaker");
      const mr = ch.startTimer(ch.startReply(m, F, E, T0 + 10_000), T0 + 10_000);
      eq(mr.tr!.cauc!.clock, { ...m.tr!.cauc!.clock!, endsAt: null, left: 290_000 }, "the caucus's clock stops with the speaker's");
      eq(mr.timer!.left, 50_000, "the speaker keeps what was left");
      ok(ch.running(mr.reply!.timer) && !ch.running(mr.timer) && !ch.running(mr.tr!.cauc!.clock), "only the reply's clock runs");
      eq(ch.startCauc(mr, T0 + 11_000), mr, "the caucus's clock can't be started under a reply");
      const mf = ch.finishReply(mr, null, T0 + 30_000);
      eq(mf.tr!.cauc!.clock!.left, 290_000, "the caucus lost none of its time to the reply");
      const on = ch.startTimer(mf, T0 + 30_000);
      ok(ch.running(on.timer) && ch.running(on.tr!.cauc!.clock), "speaker and caucus start again together");
      // Back over the start of the reply: both clocks as they were when it began.
      const mk = ch.remember(m, ch.startReply(m, F, E, T0 + 10_000), "me");
      const mb = ch.goBack(mk, T0 + 40_000, "me");
      eq(mb.timer!.left, 50_000, "Back gives the speaker's time back"); eq(mb.tr!.cauc!.clock!.left, 290_000, "and the caucus's");
      eq(mf.tr!.replies.length, floor.tr.replies.length + 1, "the committee's own list of replies has it too");
      const gen = ch.backToGeneral(ch.finishVote(Object.keys(floor.roll).reduce((x, id) => ch.cast(x, id, "for"), ch.startVote(ch.closeDebate(floor)))));
      ok(ch.canRetakeRoll(gen) && !ch.canRetakeRoll(ch.startReply(gen, F, null, at)), "the roll isn't retaken during a reply");
    }

    // Saved and opened again mid-reply (a reload, the display, a second chair): the reply is still there.
    eq(ch.normalise(json(r)), json(r), "a reply survives being saved and opened");
    eq(ch.normalise(json(ch.remember(sp, r)))!.reply, json(r.reply), "with the steps for Back too");
    eq(ch.normalise({ ...json(r), reply: { by: "nobody", to: null, timer: r.reply!.timer } })!.reply, undefined, "a reply by a state that isn't in the committee is let go");
    eq(ch.normalise({ ...json(r), reply: { by: F, to: E } })!.reply, undefined, "and one with no clock");
    eq(ch.normalise({ ...json(r), reply: { by: F, to: E } })!.timer, json(paused), "leaving the committee as it was underneath");
    eq(ch.normalise(json(sp))!.reply, undefined, "a committee saved before replies had a shape of their own opens as it is");
    ok(!("reply" in ch.normalise(json(sp))!), "with nothing added to it");

    // The state replying is marked absent mid-reply: the reply is still the chair's to finish.
    const away = ch.markRoll(r, F, "absent");
    eq(away.reply?.by, F, "a reply isn't dropped when its state is marked absent");
    eq(ch.finishReply(away, null, at + 12_000).reply, undefined, "and can be finished");
    ok(ch.rollOpen(r), "attendance can be changed during a reply");
  }

  /* ---------- the chairs' Private Notes, and the feedback for the delegate ---------- */
  {
    const c = ch.setScore(floor, E, { memo: "Clear opening" });
    eq(ch.memoOf(c, E), "Clear opening", "private notes are kept for the state");
    eq(ch.scoreOf(c, E).note, "", "and are not the feedback the delegate is sent");
    eq(c.log, floor.log, "private notes never go in the minutes (delegates' devices are sent the minutes)");
    eq(c.stats, floor.stats, "nor the analytics' record");
    eq(ch.setScore(c, E, { memo: "Clear opening" }), c, "saving the same notes again changes nothing");
    eq(ch.setScore(c, "nobody", { memo: "x" }), c, "a state that isn't in the committee has no notes");
    eq(ch.setScore(c, E, { speaking: 7 }).scores![E], { speaking: 7, diplomacy: 0, knowledge: 0, procedure: 0, note: "", memo: "Clear opening" }, "marking leaves the private notes alone");
    eq(ch.setScore(c, E, { note: "Well argued" }).scores![E], { speaking: 0, diplomacy: 0, knowledge: 0, procedure: 0, note: "Well argued", memo: "Clear opening" }, "so does writing the feedback");
    eq(ch.memoOf(ch.setScore(ch.setScore(c, E, { note: "Well argued" }), E, { memo: "Clear opening, then lost the thread" }), E), "Clear opening, then lost the thread", "and private notes written after it");
    eq(ch.scoreOf(ch.setScore(ch.setScore(c, E, { note: "Well argued" }), E, { memo: "x" }), E).note, "Well argued", "which leave the feedback alone");
    // A state with no private notes has a score exactly as one saved before there were any.
    eq(ch.setScore(floor, E, { speaking: 3 }).scores![E], { speaking: 3, diplomacy: 0, knowledge: 0, procedure: 0, note: "" }, "a score with no private notes has no memo at all");
    eq(ch.setScore(c, E, { memo: "" }).scores![E], { speaking: 0, diplomacy: 0, knowledge: 0, procedure: 0, note: "" }, "nor one whose notes were cleared");
    eq(ch.emptyScore(), { speaking: 0, diplomacy: 0, knowledge: 0, procedure: 0, note: "" }, "an empty score is what it always was");
    eq(ch.memoOf(floor, E), "", "a state never written about has none");
    // Length: an even share of the room for private notes.
    const limit = ch.noteLimit(floor);
    eq(limit, ch.MEMO_MAX, "a committee of ordinary size has the longest private notes");
    eq(ch.memoOf(ch.setScore(floor, E, { memo: "x".repeat(limit + 50) }), E).length, limit, "private notes are cut at the limit");
    eq(ch.memoOf(ch.setScore(floor, E, { memo: "x".repeat(limit - 1) + "\u{1F1E6}\u{1F1FA}" }), E), "x".repeat(limit - 1), "never through the middle of an emoji");
    // Notes already longer than the limit (the committee grew) are never cut by marking or by an edit that doesn't lengthen them.
    const long = { ...floor, scores: { [E]: { ...ch.emptyScore(), memo: "y".repeat(limit + 300) } } };
    eq(ch.memoOf(ch.setScore(long, E, { speaking: 4 }), E).length, limit + 300, "marking a state never shortens its private notes");
    eq(ch.memoOf(ch.setScore(long, E, { note: "Feedback" }), E).length, limit + 300, "nor does writing its feedback");
    eq(ch.memoOf(ch.setScore(long, E, { memo: "z" + "y".repeat(limit + 299) }), E).length, limit + 300, "an edit that doesn't lengthen them is kept whole");
    eq(ch.memoOf(ch.setScore(long, E, { memo: "y".repeat(limit + 400) }), E).length, limit + 300, "they only can't grow");
    // The feedback for the delegate is 400 characters at most, as it always was (the released copy holds no more).
    eq(ch.FEEDBACK_MAX, 400, "the feedback's length is the one the database keeps");
    eq(ch.scoreOf(ch.setScore(floor, E, { note: "f".repeat(900) }), E).note.length, 400, "feedback is cut at 400");
    eq(ch.scoreOf(ch.editNote(floor, E, "", "f".repeat(900)), E).note.length, 400, "however it is written");
    eq(ch.scoreOf(ch.setScore(floor, E, { note: "f".repeat(399) + "\u{1F1E6}\u{1F1FA}" }), E).note, "f".repeat(399), "never through the middle of an emoji");
    eq(ch.scoreOf(ch.setScore({ ...floor, scores: { [E]: { ...ch.emptyScore(), note: "g".repeat(700) } } }, E, { speaking: 2 }), E).note.length, 400, "feedback saved too long by mistake is brought back to 400 the next time the state is marked");

    // Back never takes notes away, and a step kept for Back holds no copy of them.
    const step = ch.remember(c, ch.addToList(c, F, "for"), "me");
    ok(!("scores" in step.hist!.at(-1)!), "a step for Back carries no copy of the marks and notes");
    const noted = ch.editMemo(step, E, "Clear opening", "Clear opening. Took two POIs well.");
    eq(noted.hist, step.hist, "writing private notes keeps no step for Back");
    const back = ch.goBack(noted, T0, "me");
    eq(ch.memoOf(back, E), "Clear opening. Took two POIs well.", "Back keeps the private notes as they are now");
    eq(back.debate.list.length, 0, "while undoing the step itself");
    // A step saved by an earlier build still carries the marks: they are dropped from it the next time a step is kept.
    const older = { ...step, hist: [{ ...step.hist![0], scores: c.scores }] };
    ok(ch.remember(older, ch.addToList(older, D, "for"), "me").hist!.every((h) => !("scores" in h)), "copies kept by an earlier build are let go");
    eq(ch.fit(noted).scores, noted.scores, "making the committee fit never touches the notes or the feedback");

    // Two chairs on one state's notes, or a change replayed on a newer copy: nothing either wrote is lost.
    for (const [what, edit, read] of [
      ["private notes", ch.editMemo, ch.memoOf],
      ["feedback", ch.editNote, (x: ch.Chamber, who: string) => ch.scoreOf(x, who).note],
    ] as const) {
      const c1 = edit(floor, E, "", "Clear opening");
      eq(read(c1, E), "Clear opening", `${what}: a first one for a state with none`);
      const mine = (x: ch.Chamber) => edit(x, E, "Clear opening", "Clear opening\nStrong on facts");
      eq(read(mine(c1), E), "Clear opening\nStrong on facts", `${what}: typing on the end`);
      const theirs = edit(c1, E, "Clear opening", "Clear opening\nRead from notes");
      eq(read(mine(theirs), E), "Clear opening\nRead from notes\nStrong on facts", `${what}: replayed on the other chair's copy, both additions are kept`);
      eq(mine(mine(c1)), mine(c1), `${what}: replayed on a copy that already has it, nothing is doubled`);
      const rewrite = edit(theirs, E, "Clear opening", "Confident opening");
      eq(read(rewrite, E), "Confident opening\nRead from notes", `${what}: a line rewritten while another chair adds a line: both changes are made, each in its place`);
      eq(edit(rewrite, E, "Clear opening", "Confident opening"), rewrite, `${what}: and isn't added twice`);
      eq(read(edit(theirs, E, "Clear opening", ""), E), "\nRead from notes", `${what}: clearing the box takes away what it held, never what another chair added meanwhile`);
      // The old way put the whole box in again, on a new line, every time a chair changed the middle of a note while
      // another chair's words came in: a note could double with each save. Now each change lands once, where it was made.
      let doc = edit(c1, E, "Clear opening", "Clear opening\nRead from notes\nGood close");
      let box = "Clear opening"; // a second chair's box, which has not yet taken the longer note in
      for (const next of ["Clear, calm opening", "Clear, calm, loud opening", "Clear, calm, loud, long opening"]) { doc = edit(doc, E, box, next); box = next; }
      eq(read(doc, E), "Clear, calm, loud, long opening\nRead from notes\nGood close", `${what}: three saves from a box that is behind leave one copy of every line`);
      eq(read(edit(c1, E, "Clear opening", ""), E), "", `${what}: can be cleared when no one else has changed it`);
      eq(edit(c1, E, "same", "same"), c1, `${what}: no change, nothing saved`);
      eq(edit(c1, "nobody", "", "x"), c1, `${what}: none for a state that isn't in the committee`);
    }
    eq(ch.scoreOf(ch.editMemo(c, E, "Clear opening", "Clear opening!"), E).note, "", "editing the private notes never writes the feedback");
    eq(ch.memoOf(ch.editNote(c, E, "", "Well argued"), E), "Clear opening", "and editing the feedback never touches the private notes");
    // The speaker changes mid-typing: the box's last words still go to the state they were written for.
    const moved = ch.editMemo(speak(ch.yieldToChair(ch.endSpeech(speak(c, E), T0 + 5_000, E), E, 0), F), E, "Clear opening", "Clear opening, ran over");
    eq(ch.memoOf(moved, E), "Clear opening, ran over", "notes saved after the next speaker was called go to the right state");
    eq(ch.memoOf(moved, F), "", "not to the new speaker");
    // During a reply, a vote, anything: notes can always be written.
    eq(ch.memoOf(ch.editMemo(ch.startVote(ch.closeDebate(c)), E, "Clear opening", "Clear opening!"), E), "Clear opening!", "private notes can be written during a vote");
    // Saved and opened again, and committees saved before there were private notes.
    eq(ch.memoOf(ch.normalise(json(noted))!, E), "Clear opening. Took two POIs well.", "private notes survive being saved and opened");
    const old = ch.setScore(ch.setScore(floor, E, { speaking: 6, note: "Good work" }), F, { diplomacy: 2 });
    ok(Object.values(old.scores!).every((x) => !("memo" in x)), "a committee marked before there were private notes has none");
    eq(ch.normalise(json(old)), json(old), "and opens exactly as it was saved");
    eq(ch.memoOf(ch.normalise(json(old))!, E), "", "with no private notes");
    eq(ch.scoreOf(ch.editMemo(ch.normalise(json(old))!, E, "", "First"), E), { speaking: 6, diplomacy: 0, knowledge: 0, procedure: 0, note: "Good work", memo: "First" }, "and takes its first ones without losing a mark or the feedback");
    const bad = ch.normalise({ ...json(old), scores: { ...json(old.scores!), [E]: { ...old.scores![E], memo: 5 }, [F]: { ...old.scores![F], memo: "" } } })!;
    eq(bad.scores, json(old.scores), "private notes that aren't text are let go, and the marks and feedback stay");
    const junk = { ...json(old), scores: { ...json(old.scores!), [D]: "not a score", [A]: 7, [C]: null } };
    eq(ch.normalise(json(junk))!.scores, { ...junk.scores, [D]: ch.emptyScore(), [A]: ch.emptyScore(), [C]: ch.emptyScore() }, "a score that isn't one at all doesn't stop the committee opening: it becomes an empty one");

    /* Private means private. A sentinel is written into one state's private notes and another's feedback, every way the
       console can, and then looked for in everything that leaves the chairs' hands. What the database sends is mirrored
       here from its own SQL: room_sync (0041) sends delegates' devices the committee without `hist`, `scores` and
       `awards`; conference_wall (0039) sends organisers it without `hist`, `log`, `background` and `scores`;
       release_marks (0042) copies, for each state, the average of the four marks and `note` (400 characters), and
       nothing else. */
    const SECRET = "PRIVATE-SENTINEL-7f3a";
    const FEED = "FEEDBACK-SENTINEL-91bc";
    let p = ch.remember(floor, speak(floor, E), "me");
    p = ch.editMemo(p, E, "", `Rambling. ${SECRET}`);                // the floor box
    p = ch.setScore(p, F, { memo: `${SECRET} again`, speaking: 8 }); // marked, with notes
    p = ch.editNote(p, F, "", `Well prepared. ${FEED}`);            // the feedback, in Analytics
    p = ch.editMemo(p, D, "", `${SECRET} only`);                    // notes, no marks and no feedback
    p = ch.remember(p, ch.yieldToChair(ch.endSpeech(p, T0 + 30_000, E), E, 0), "me");
    p = ch.remember(p, ch.finishReply(ch.startTimer(ch.startReply(p, F, E, T0 + 31_000), T0 + 31_000), null, T0 + 40_000), "me");
    p = ch.normalise(json(ch.fit(p)))!;
    const holds = (x: unknown) => JSON.stringify(x).includes(SECRET);
    ok(holds(p.scores), "the private notes are in the committee the chairs keep");
    ok(!holds(p.log), "never in the minutes");
    ok(!holds(p.stats), "never in the analytics' record");
    ok(!holds(p.hist), "never in a step kept for Back");
    const { scores: _sc, ...unscored } = p;
    ok(!holds(unscored), "nowhere in the committee but its scores");
    const { hist: _h, scores: _s, awards: _a, ...toDevices } = p;
    ok(!holds(toDevices), "delegates' devices are never sent them");
    const { hist: _h2, log: _l, background: _b, scores: _s2, ...toWall } = p;
    ok(!holds(toWall), "nor the conference's organisers");
    const rows = released(p);
    ok(!holds(rows), "Release Marks never sends them");
    ok(rows.every((r) => Object.keys(r).join() === "state_id,state_name,mark,note"), "a released row is the state, its mark and its feedback, nothing more");
    eq(rows.find((r) => r.state_id === F), { state_id: F, state_name: name(F), mark: 2, note: `Well prepared. ${FEED}` }, "the feedback is what the delegate is sent, with the mark");
    eq(rows.find((r) => r.state_id === D), undefined, "a state with private notes alone is sent nothing");
    eq(rows.find((r) => r.state_id === E), undefined, "nor one whose only writing is private");
    eq(rows.length, 1, "only the state that was marked");
    // Awards (sent to delegates' devices and published) name states, never notes.
    ok(!holds(ch.normalise(json({ ...p, awards: p.awards ?? [] }))!.awards ?? []), "awards hold no notes");
  }

  /* ---------- a score saved by hand is made sound, never trusted ---------- */
  {
    const raw = json(floor) as unknown as Record<string, unknown>;
    raw.scores = { [A]: { speaking: "<img src=x onerror=alert(1)>", diplomacy: 99, knowledge: -3, procedure: 7.6, memo: 5 }, [C]: "nonsense", [D]: { speaking: 4, diplomacy: 0, knowledge: 0, procedure: 0, note: "Good" } };
    const c = ch.normalise(raw)!;
    eq(ch.scoreOf(c, A), { speaking: 0, diplomacy: 10, knowledge: 0, procedure: 8, note: "" }, "marks become whole numbers out of 10, a missing note is empty and a non-text memo goes");
    eq(ch.scoreOf(c, C), { speaking: 0, diplomacy: 0, knowledge: 0, procedure: 0, note: "" }, "a score that isn't one becomes an empty score");
    eq(ch.scoreOf(c, D).note, "Good", "a sound score is kept as it was");
    const sound = ch.setScore(floor, A, { speaking: 3, note: "Fine" });
    ok(ch.normalise(json(sound))!.scores === undefined || JSON.stringify(ch.normalise(json(sound))!.scores) === JSON.stringify(sound.scores), "sound scores come back exactly as they were saved");
  }

  /* ---------- no vote starts while a right of reply is heard ---------- */
  {
    const replying = ch.startReply(floor, A, null, 30);
    if (replying !== floor && floor.tr) {
      const m = replying.tr!.motions.find((x) => x.status === "waiting");
      if (m) eq(ch.voteMotion(replying, m.id), replying, "a motion can't be put to the vote during a reply");
    }
    ok(!ch.startVote(replying).poll && ch.startVote(replying).step === replying.step, "the vote on the resolution can't start during a reply");
  }

  return n;
}

/** What Release Marks copies out for each state, as the database does it (supabase/migrations/0042_feedback.sql,
    release_marks): for every state with a score, the four marks added up (0 to 40) and averaged out of 10, and the
    first 400 characters of `note`; a state with no marks and no note is left out. Nothing else in a score is read. */
export function released(c: ch.Chamber): { state_id: string; state_name: string; mark: number | null; note: string }[] {
  const num = (v: unknown) => (typeof v === "number" ? v : Number(v) || 0);
  return c.delegates.flatMap((d) => {
    const sc = (c.scores as Record<string, Record<string, unknown>> | undefined)?.[d.id];
    if (!sc || typeof sc !== "object" || !d.id || !d.name) return [];
    const total = Math.min(40, Math.max(0, num(sc.speaking) + num(sc.diplomacy) + num(sc.knowledge) + num(sc.procedure)));
    const note = Array.from(typeof sc.note === "string" ? sc.note : "").slice(0, 400).join("");
    return total > 0 || note.trim() ? [{ state_id: d.id.slice(0, 100), state_name: d.name.slice(0, 80), mark: total > 0 ? Math.round((total / 4) * 10) / 10 : null, note }] : [];
  });
}

/** The most a committee can hold: 200 states, every state's private notes and feedback as long as they may be, a full
    set of minutes. It still fits, and nothing written is ever cut to make it fit. Then a committee of 40, as full as it
    can be: Back still has room. */
export function checkNotesFit(make: (names: string[], ids: string[]) => ch.Chamber, label: string): number {
  const full = (count: number) => {
    const names = Array.from({ length: count }, (_, i) => `The Democratic Republic of State Number ${String(i).padStart(3, "0")}`);
    let c = make(names, names.map((_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`));
    assert.equal(c.delegates.length, count, `${label}: a committee of ${count}`);
    c = ch.markAllRoll(ch.startRoll(c), "voting");
    for (const d of c.delegates) c = ch.setScore(c, d.id, { speaking: 10, diplomacy: 10, knowledge: 10, procedure: 10, note: "f".repeat(ch.FEEDBACK_MAX + 100), memo: "n".repeat(ch.MEMO_MAX + 100) });
    for (let i = 0; i < ch.LOG_MAX + 50; i++) c = ch.remember(c, ch.note(c, `A line of the minutes about as long as they usually are, number ${i}, with a state's name in it`), "me");
    assert.equal(c.log.length, ch.LOG_MAX, `${label}: the minutes are full`);
    return c;
  };
  const memos = (c: ch.Chamber) => c.delegates.reduce((sum, d) => sum + ch.memoOf(c, d.id).length, 0);
  const feedback = (c: ch.Chamber) => c.delegates.reduce((sum, d) => sum + ch.scoreOf(c, d.id).note.length, 0);
  const size = (c: ch.Chamber) => JSON.stringify({ ...c, background: null }).length;
  let n = 0;

  // Every size of committee, as full as it can be, can be saved, with every word of both kinds of writing.
  for (const count of [1, 2, 20, 21, 40, 100, 101, 117, 118, 150, 199, ch.MAX_DELEGATES]) {
    const c = full(count);
    const limit = ch.noteLimit(c);
    assert.ok(limit >= 70 && limit <= ch.MEMO_MAX, `${label}: ${count} states have ${limit} characters of private notes each`);
    assert.equal(memos(c), count * limit, `${label}: ${count} states: every state's private notes are whole`);
    assert.equal(feedback(c), count * ch.FEEDBACK_MAX, `${label}: ${count} states: and every state's feedback`);
    assert.ok(size(c) <= ch.SIZE_BUDGET, `${label}: ${count} states, as full as can be, is ${size(c)} characters, within the ${ch.SIZE_BUDGET} it may be`);
    const fitted = ch.fit(c);
    assert.deepEqual(fitted.scores, c.scores, `${label}: ${count} states: nothing written is cut to make it fit`);
    n += 5;
  }
  assert.equal(ch.noteLimit(full(20)), ch.MEMO_MAX, `${label}: 20 states have the longest private notes`);
  assert.equal(ch.noteLimit(full(100)), 400, `${label}: 100 states have 400 characters each`);
  assert.equal(ch.noteLimit(full(150)), 226, `${label}: a very large committee has less, so that everyone's feedback still fits`);
  assert.equal(ch.noteLimit(full(ch.MAX_DELEGATES)), 70, `${label}: and the biggest there can be has 70`);

  const mid = full(40);
  assert.equal(ch.noteLimit(mid), 1000, `${label}: 40 states have 1,000 characters each`);
  assert.equal(memos(mid), ch.MEMOS_TOTAL, `${label}: the private notes share the room evenly`);
  assert.ok(size(mid) <= ch.SIZE_BUDGET && mid.hist!.length >= 1, `${label}: as full as it can be, Back still has a step (${mid.hist!.length})`);
  // The database counts bytes: writing that would take the committee past what can be saved is refused, whatever the script.
  const bytes = (c: ch.Chamber) => new TextEncoder().encode(JSON.stringify({ ...c, hist: undefined, background: null })).length;
  let cjk = full(100);
  for (const d of cjk.delegates) cjk = ch.setScore(cjk, d.id, { note: "\u4e2d".repeat(ch.FEEDBACK_MAX), memo: "\u6587".repeat(ch.noteLimit(cjk)) });
  assert.ok(bytes(cjk) <= ch.SIZE_BUDGET, `${label}: notes in Chinese never take a committee past what can be saved (${bytes(cjk)} bytes)`);
  return n + 8;
}
