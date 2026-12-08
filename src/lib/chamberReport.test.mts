// Run with: npx tsx src/lib/chamberReport.test.mts
import * as ch from "./chamber.ts";
import { dateRange, hasActivity, reportCss, reportData, reportHtml, votesFrom } from "./chamberReport.ts";
let checks = 0;
const ok = (v: unknown, m: string) => { checks++; if (!v) { console.error("FAIL", m); process.exit(1); } };
const count = (hay: string, needle: string) => hay.split(needle).length - 1;

const names = ["Australia", "Brazil", "China", "Denmark", "Egypt", "France", "Germany", "India", "Japan", "Kenya", "Korea (Republic of)", "Mexico", "Sweden", "UK", "USA"];
const ids = names.map((_, i) => "d" + i);
const id = (n: string) => ids[names.indexOf(n)];
const AT = Date.UTC(2026, 10, 27, 23, 0); // 10 am on 28 November in Sydney
ch.setSkew(AT - Date.now()); // the minutes' clock reads the same morning

// Dates, always in Sydney time
ok(dateRange(AT, AT + 3_600_000) === "28 November 2026", "one day: " + dateRange(AT, AT + 3_600_000));
ok(dateRange(AT, AT + 86_400_000) === "28–29 November 2026", "two days: " + dateRange(AT, AT + 86_400_000));
ok(dateRange(AT, AT + 4 * 86_400_000) === "28 November – 2 December 2026", "two months");
ok(dateRange(Date.UTC(2026, 11, 30, 23), Date.UTC(2027, 0, 1, 23)) === "31 December 2026 – 2 January 2027", "two years");

/* ---------- An empty committee still makes a whole report ---------- */
{
  const e = ch.create("Empty Council", "A topic", 60, [], []);
  ok(!hasActivity(e), "a new committee has nothing to export");
  const r = reportData(e);
  ok(r.states.length === 0 && r.votes.length === 0 && r.activity.length === 0, "nothing in it");
  const html = reportHtml(r);
  ok(html.includes("Empty Council") && html.includes("No votes yet.") && html.includes("No activity yet.") && html.includes("No notes yet."), "empty sections say so");
  ok(!html.includes("Motions"), "an Evatt council has no motions section when there are none");
}

/* ---------- A Trinity committee, run through the engine ---------- */
let c = ch.createTrinity("Disarmament Committee", "Removal of Nuclear Weapons", 90, names, ids);
ok(!hasActivity(c), "nothing yet");
c = ch.markAllRoll(ch.startRoll(c), "voting");
c = ch.markRoll(c, id("Kenya"), "present");
c = ch.markRoll(c, id("USA"), "absent");
ok(hasActivity(c), "a roll is something to export");
c = ch.beginDebate(c);
c = ch.callStatement(c, id("Brazil"));
c = ch.startTimer(c, AT); c = ch.endSpeech(c, AT + 70_000, id("Brazil"));
c = ch.askPoi(c, id("China"), id("Brazil"), 0); c = ch.answerPoi(c, id("Brazil"), id("China"), 0, AT + 80_000); c = ch.donePoi(c, id("Brazil"), id("China"), 0, AT + 90_000);
c = ch.yieldToChair(c, id("Brazil"), 1);
c = ch.endStatements(c);
// a motion by roll call from a state with brackets in its name, then one the chair overrules
c = ch.addMotion(c, "m1", { kind: "mod", by: id("Japan"), topic: "Funding (and oversight)", total: 300, per: 30 });
c = ch.voteMotion(c, "m1");
c = ch.pollByRoll(c, true);
c = ch.pollCast(c, id("Japan"), "for"); c = ch.pollCast(c, id("India"), "against"); c = ch.pollCast(c, id("Korea (Republic of)"), "abstain");
c = ch.decideMotion(c, null, "m1");
c = ch.endCaucus(c);
c = ch.addMotion(c, "m2", { kind: "unmod", by: id("India"), total: 600 });
c = ch.voteMotion(c, "m2"); c = ch.tally(c, "no", 1);
c = ch.decideMotion(c, "for", "m2");
c = ch.endCaucus(c);
c = ch.addMotion(c, "m3", { kind: "unmod", by: id("Kenya"), total: 120 });
c = ch.withdrawMotion(c, "m3");
c = { ...c, step: "general", after: null, tr: { ...c.tr!, cauc: null, saved: null }, debate: ch.emptyDebate() };
// a right of reply and a point
c = ch.startReply(c, id("France"), id("Germany"), AT + 100_000); c = ch.finishReply(c, "apologised");
c = ch.logPoint(c, "order");
// the roll taken again
c = ch.retakeRoll(c, AT + 200_000);
c = ch.markAllRoll(c, "present");
// a draft resolution through to its vote
c = { ...c, tr: { ...c.tr!, docs: [...c.tr!.docs, { id: "x1", kind: "draft", title: "Resolution on Verification", week: 1, seen: true, proposer: id("China"), seconder: id("Denmark"), sponsors: [], status: "approved", link: "", clauses: "", at: 1, from: [], result: null }] } };
c = { ...c, step: "general" };
c = ch.introduceDraft(c, "x1");
c = ch.pickRole(c, "opposer", id("India"));
c = ch.startSpeeches(c);
c = ch.callProposer(c); c = ch.endSpeech(c, AT + 300_000, id("China")); c = ch.yieldToChair(c, id("China"), 0);
c = ch.callSeconder(c); c = ch.endSpeech(c, AT + 400_000, id("Denmark")); c = ch.yieldToChair(c, id("Denmark"), 0);
c = ch.callOpposer(c); c = ch.endSpeech(c, AT + 500_000, id("India")); c = ch.yieldToChair(c, id("India"), 0);
c = ch.endCaucus(c);
c = ch.submitAmendment(c, "a1", id("Egypt"), "Clause 1", "Change it", [id("France"), id("Sweden")], id("Germany"));
c = ch.submitAmendment(c, "a2", id("Mexico"), "Clause 2", "Change it", [id("Sweden")], null);
c = ch.entertain(c, "a1"); c = ch.amendAsk(c, "a1");
c = ch.tally(c, "yes", 1); c = ch.tally(c, "yes", 1); c = ch.decideAsk(c, null, "a1");
c = ch.amendVote(c, "a1"); c = ch.tally(c, "yes", 1); c = ch.decideAmendment(c, null, "a1");
c = ch.entertain(c, "a2"); c = ch.amendAsk(c, "a2"); c = ch.tally(c, "no", 1); c = ch.decideAsk(c, null, "a2");
c = ch.tally(c, "no", 1); c = ch.decideAmendment(c, null, "a2");
c = ch.closeDebate(c);
for (const who of [id("India"), id("Denmark"), id("China")]) { c = ch.callCloser(c, who); c = ch.endSpeech(c, AT + 600_000, who); }
c = ch.startVote(c);
for (const d of c.delegates) c = ch.cast(c, d.id, d.name === "UK" ? "against" : d.name === "Kenya" ? "abstain" : "for");
c = ch.finishVote(c);
ok(c.step === "closed" && c.outcome?.passed, "the resolution passed: " + c.step);
// marks, one with a long note full of markup
const long = ("A thoughtful speech on verification <b>& \"safeguards\"</b>. ").repeat(30).trim();
c = ch.setScore(c, id("China"), { speaking: 8, diplomacy: 7, knowledge: 9, procedure: 6 });
c = { ...c, scores: { ...c.scores, [id("China")]: { ...ch.scoreOf(c, id("China")), memo: long } } }; // longer than the console takes today: the report never cuts a note
c = ch.setScore(c, id("China"), { note: "Clear and well researched." });
c = ch.setScore(c, id("Brazil"), { speaking: 5, note: "Good opening" });
c = ch.editMemo(c, id("Kenya"), "", "Quiet in the first session");

const votes = votesFrom(c);
const q = votes.map((v) => v.question);
ok(votes.length === 7, `seven votes: ${JSON.stringify(q)}`);
ok(q[0] === "Motion: Japan proposes · Moderated Caucus · 5:00 on Funding (and oversight), 30s each", "a motion's own words: " + q[0]);
ok(!votes[0].passed && votes[0].result === "Failed" && votes[0].yes === 1 && votes[0].no === 1 && votes[0].abstain === 1, "the roll-call count");
ok(votes[0].ballots?.for === "Japan" && votes[0].ballots.against === "India" && votes[0].ballots.abstain === "Korea (Republic of)", "who voted how, a bracketed name kept whole: " + JSON.stringify(votes[0].ballots));
ok(votes[1].overruled && votes[1].passed && votes[1].no === 1 && votes[1].question.startsWith("Motion: India proposes"), "the chair's overrule");
ok(q[2] === "Debate the amendment from Egypt" && votes[2].passed, "the vote to debate: " + q[2]);
ok(q[3] === "Amendment from Egypt" && votes[3].passed && votes[3].yes === 1, "the amendment's vote");
ok(q[4] === "Debate the amendment from Mexico" && !votes[4].passed, "not debated");
ok(q[5] === "Amendment from Mexico" && votes[5].result === "Failed", "failed");
ok(q[6] === "Resolution: Resolution on Verification" && votes[6].yes === 13 && votes[6].no === 1 && votes[6].abstain === 1 && votes[6].result === "Passed", "the resolution: " + JSON.stringify(votes[6]));

const r = reportData(c, { conference: "Trinity Grammar MUN 2026" });
ok(r.procedure === "Trinity Grammar MUN" && r.conference === "Trinity Grammar MUN 2026" && r.topic === "Removal of Nuclear Weapons", "header");
ok(r.resolutions.length === 1 && r.resolutions[0].result === "Passed", "the resolutions and their results");
const sum = ch.summary(c);
ok(r.states.length === names.length && r.states.every((s) => { const x = sum.find((y) => y.id === s.id)!; return x.secs === s.secs && x.speeches === s.speeches && x.asked === s.asked && x.answered === s.answered && x.amendments === s.amendments && x.signed === s.signed; }), "every state's figures are the Analytics panel's");
ok(r.states.every((s, i) => i === 0 || r.states[i - 1].secs > s.secs || (r.states[i - 1].secs === s.secs && (r.states[i - 1].speeches > s.speeches || (r.states[i - 1].speeches === s.speeches && r.states[i - 1].name.localeCompare(s.name) <= 0)))), "sorted as By State sorts");
const china = r.states.find((s) => s.name === "China")!;
ok(china.marks.join() === "8,7,9,6" && china.total === 30 && china.roles.includes("Proposer"), "marks and roles");
ok(r.states.find((s) => s.name === "France")!.replies === 1 && r.states.find((s) => s.name === "Brazil")!.answered === 1 && r.states.find((s) => s.name === "China")!.asked === 1, "rights of reply apart from POIs answered");
ok(r.notes.length === 3 && r.notes.find((n) => n.name === "China")!.memo === long, "private notes kept in full");
ok(r.notes.find((n) => n.name === "China")!.feedback === "Clear and well researched." && r.notes.find((n) => n.name === "Brazil")!.feedback === "Good opening" && r.notes.find((n) => n.name === "Brazil")!.memo === "", "the feedback for the delegate, apart from the private notes");
ok(r.notes.find((n) => n.name === "Kenya")!.memo === "Quiet in the first session" && r.notes.find((n) => n.name === "Kenya")!.feedback === "", "a state with private notes alone is in the chairs' report");
ok(r.rollHeads.length === 2 && r.rollHeads[0].startsWith("Roll 1, to ") && r.rollHeads[1] === "Current Roll", "each roll: " + JSON.stringify(r.rollHeads));
const usa = r.roll.find((x) => x.name === "USA")!, kenya = r.roll.find((x) => x.name === "Kenya")!;
ok(usa.marks.join("|") === "Absent|Present" && kenya.marks.join("|") === "Present|Present", "the roll then and now: " + usa.marks.join("|"));
ok(r.motions.length === 3 && r.motions.map((m) => m.result).join() === "Failed,Passed,Withdrawn", "every motion: " + r.motions.map((m) => m.result).join());
ok(c.stats.filter((x) => (x.kind as string) === "right").length === 1 && c.tr!.replies.length === 1, "Trinity keeps the reply twice");
ok(r.replies.length === 1 && r.replies[0].secs !== null && r.replies[0].by === "France" && r.replies[0].to === "Germany" && r.replies[0].outcome === "Apologised", "the right of reply");
ok(r.figures.find((f) => f.label === "Points of Order")!.value === "1" && r.figures.find((f) => f.label === "Votes Taken")!.value === "7", "the figures");
ok(r.activity.length === c.stats.length && r.minutes.length === c.log.length, "all the activity and all the minutes");

const html = reportHtml(r);
for (const n of names) ok(html.includes(n.replace("(", "(")), `${n} is in the report`);
ok(html.includes("Rights of Reply") && html.includes("Motions") && html.includes("Attendance") && html.includes("Minutes"), "every section");
ok(!html.includes("<b>& \"safeguards\"</b>") && html.includes("&lt;b&gt;&amp; &quot;safeguards&quot;&lt;/b&gt;"), "the note is escaped");
ok(count(html, "A thoughtful speech on verification") === 30, "the long note is there whole");
ok(count(html, "<h4>Private Notes</h4>") === 2 && count(html, "<h4>Feedback for the Delegate</h4>") === 2, "each kind of writing under its own name, only where there is some");
ok(html.indexOf("<h4>Private Notes</h4><p>A thoughtful speech") < html.indexOf("<h4>Feedback for the Delegate</h4><p>Clear and well researched.</p>"), "China's private notes, then its feedback");
ok(html.includes("<h4>Private Notes</h4><p>Quiet in the first session</p>") && html.includes("<h4>Feedback for the Delegate</h4><p>Good opening</p>"), "Kenya's and Brazil's under the right names");
ok(html.includes("are never released"), "and the page says which is which");

// Back takes a vote away from the minutes, so it leaves the report too
{
  const before = c;
  let w = ch.remember(before, ch.reopenVote(before));
  ok(votesFrom(w).length === 7 && votesFrom(w)[6].reopened, "reopened");
  w = ch.goBack(w, AT);
  ok(votesFrom(w).length === 7 && !votesFrom(w)[6].reopened, "and back again");
  let u = ch.startVote({ ...ch.create("U", "T", 60, names, ids), step: "closing" } as ch.Chamber);
  u = ch.markAllRoll(ch.startRoll({ ...u, step: "welcome" } as ch.Chamber), "voting");
  u = ch.startVote({ ...u, step: "closing" } as ch.Chamber);
  for (const d of u.delegates) u = ch.cast(u, d.id, "for");
  const done = ch.remember(u, ch.finishVote(u));
  ok(votesFrom(done).length === 1 && votesFrom(ch.goBack(done, AT)).length === 0, "a vote taken back is gone");
}
// Two days: each day is marked, and a roll's time says which day
{
  const two = { ...c, log: [...c.log, { at: AT + 86_400_000, text: "Committee reopened" }] };
  const tr2 = reportData(two);
  ok(tr2.days && tr2.dates === "28–29 November 2026", "two days: " + tr2.dates);
  ok(count(reportHtml(tr2), 'class="day"') >= 2, "a line for each day");
  for (const h of [reportHtml(tr2), reportHtml(reportData(c))]) ok(count(h, "<tbody") === count(h, "</tbody>") && count(h, "<table") === count(h, "</table>") && count(h, "<tr") === count(h, "</tr>"), "every table is closed");
  ok(/^Roll 1, to .+ \d+ \w+$/.test(tr2.rollHeads[0]), "the roll's day: " + tr2.rollHeads[0]);
  ok(!reportData(c).days && !count(reportHtml(reportData(c)), 'class="day"'), "one day: no day lines");
}

/* ---------- Evatt: the topic names its resolution; a reopened vote is marked ---------- */
{
  let e = ch.create("Security Council", "The Situation in Haiti", 60, names, ids);
  e = ch.markAllRoll(ch.startRoll(e), "voting");
  e = ch.beginDebate(e);
  e = ch.pickRole(e, "proposer", id("France")); e = ch.pickRole(e, "seconder", id("UK")); e = ch.pickRole(e, "opposer", id("China"));
  e = ch.startSpeeches(e);
  e = ch.callProposer(e); e = ch.endSpeech(e, AT, id("France"));
  e = ch.startReply(e, id("China"), id("France")); e = ch.finishReply(e);
  ok(e.stats.at(-1)?.kind === "right", "Evatt records a right of reply as a stat");
  e = { ...e, step: "closing", speech: null, timer: null };
  e = ch.startVote(e);
  for (const d of e.delegates) e = ch.cast(e, d.id, "for");
  e = ch.finishVote(e);
  e = ch.reopenVote(e);
  e = ch.finishVote(e);
  const v = votesFrom(e);
  ok(v.length === 2 && v.every((x) => x.question === "Resolution: The Situation in Haiti"), "Evatt's resolution: " + JSON.stringify(v.map((x) => x.question)));
  ok(v[0].reopened && !v[1].reopened, "the first count was reopened");
  const er = reportData(e);
  ok(er.replies.length === 1 && er.replies[0].by === "China" && er.replies[0].to === "France" && er.states.find((x) => x.name === "China")!.replies === 1, "an Evatt right of reply, from the stats");
  ok(er.activity.some((a) => a.what === "Right of Reply to France"), "and in the activity");
  ok(er.figures.find((f) => f.label === "Resolutions Passed")!.value === "1", "a reopened vote is counted once");
  ok(!er.figures.some((f) => f.label === "Motions Passed"), "no motions in Evatt");
  e = ch.newResolution(e, "Next Topic");
  ok(votesFrom(e)[0].question === "Resolution: The Situation in Haiti", "the first resolution keeps its name after the next is opened");
}

/* ---------- Standard: a divided question ---------- */
{
  const sn = names.slice(0, 8);
  let v = ch.createStandard("DISEC", "Autonomous weapons", 60, sn, sn.map((_, i) => `d${i}`), ["R1"]);
  v = ch.endStatements(ch.beginDebate(ch.markAllRoll(ch.startRoll(v), "present")));
  v = ch.introduceDraft(v, "res0");
  v = ch.startVote({ ...v, step: "closing" } as ch.Chamber);
  v = ch.divideQuestion(v, ["Clause 2"]);
  const all = (x: ch.Chamber, b: ch.Ballot[]) => b.reduce((y, ballot, i) => ch.answer(y, `d${i}`, ballot), x);
  v = ch.finishVote(all(v, ["for", "for", "for", "for", "for", "against", "against", "against"]));
  v = ch.finishVote(all(v, ["for", "for", "for", "for", "for", "for", "against", "against"]));
  const sv = votesFrom(v);
  ok(sv.length === 2 && sv[0].question === "Part 1 of the resolution: Clause 2" && sv[0].result === "Kept" && sv[0].yes === 5, "a part kept: " + JSON.stringify(sv[0]));
  ok(sv[1].question === "Resolution: R1" && sv[1].result === "Passed" && sv[1].yes === 6, "then the resolution: " + JSON.stringify(sv[1]));
  ok(reportData(v).procedure === "Standard", "Standard");
}

/* ---------- 200 states ---------- */
{
  const many = Array.from({ length: ch.MAX_DELEGATES }, (_, i) => `State ${i + 1}`);
  let b = ch.create("General Assembly", "T", 60, many, many.map((_, i) => `s${i}`));
  for (let i = 0; i < many.length; i++) b = ch.record(b, `s${i}`, "speaker", i % 90, AT + i * 1000);
  const br = reportData(b);
  ok(br.states.length === 200 && br.roll.length === 200 && br.activity.length === 200, "every one of 200 states");
  ok(br.states[0].secs === 89, "the longest first");
  ok(count(reportHtml(br), "<tr>") > 600, "a row for each");
}

/* ---------- Minutes past the cap: the votes and minutes say they are incomplete ---------- */
{
  let m = ch.create("Cap", "T", 60, ["A"], ["a"]);
  m = { ...m, log: Array.from({ length: ch.LOG_MAX }, (_, i) => ({ at: AT + i * 1000, text: `Line ${i}` })) } as typeof m;
  const mr = reportData(m), mh = reportHtml(mr);
  ok(mr.minutesCut && mh.includes("votes taken before those are not listed or counted") && mh.includes("earlier ones, and any votes in them"), "a cut log is called out under votes and minutes");
  ok(!reportHtml(reportData(c)).includes("not listed or counted"), "an uncut log says nothing");
  ok(mh.includes(`<p class="credit">Compiled with Collex</p>`), "the credit line");
}

/* ---------- Names, notes and titles never reach the page as markup ---------- */
{
  const evil = `<img src=x onerror=alert(1)> & "q" 'a'`;
  let x = ch.create(evil, evil, 60, [evil], ["e"]);
  x = ch.setScore(x, "e", { note: evil, memo: `${evil} privately` });
  ok(hasActivity(ch.setScore(ch.create("N", "T", 60, ["A"], ["a"]), "a", { memo: "Only private notes" })), "private notes alone are something to export");
  x = ch.record(x, "e", "speaker", 30, AT);
  x = ch.record(x, "gone", "speaker", 30, AT);
  const h = reportHtml(reportData(x, { conference: evil })) + reportCss(reportData(x));
  ok(!h.includes("<img src=x"), "escaped");
  ok(h.includes("&lt;img src=x onerror=alert(1)&gt; &amp; &quot;q&quot; &#39;a&#39;"), "escaped form present");
  ok(reportData(x).activity.some((a) => a.who === "A removed state"), "a removed state is named as one");
  ok(!/content:"[^"]*<[^"]*"/.test(reportCss({ title: "a</style><script>" })) && reportCss({ title: 'x" ; } body{display:none' }).includes('x\\" ; }'), "the title is safe in the page's style");
}
// The organisers' copy: even given a committee with marks and notes in it, none of them, the votes or the minutes are printed.
{
  const lean = reportHtml(reportData(c, { conference: "A Conference", lean: true }));
  const count = (t: string, x: string) => t.split(x).length - 1;
  ok(!lean.includes("Marks") && !lean.includes("Private Notes") && !lean.includes("Feedback for the Delegate"), "no marks or notes headings");
  ok(!lean.includes("Clear and well researched") && !lean.includes("Quiet in the first session") && !lean.includes("thoughtful speech"), "no feedback or private notes");
  ok(!lean.includes("<h2>Votes") && !lean.includes("<h2>Minutes") && !lean.includes("Votes Taken"), "no votes or minutes");
  ok(lean.includes("<h2>By State") && lean.includes("<h2>Attendance") && lean.includes("<h2>Activity"), "what happened is there");
  ok(count(lean, "<tr") === count(lean, "</tr>") && count(lean, "<table") === count(lean, "</table>"), "every table is closed");
  // What the organisers' wall really holds: the state without its history, minutes, background and marks, read with an empty log.
  const { hist: _h, log: _l, background: _b, scores: _s, ...rest } = JSON.parse(JSON.stringify(c));
  const wall = ch.normalise({ ...rest, log: [] });
  ok(!!wall && hasActivity(wall), "the wall's copy still has something to report");
  const wr = reportData(wall!, { conference: "A Conference", lean: true });
  const full = reportData(c);
  ok(wr.states.length === full.states.length && wr.states.every((r, i) => r.speeches === full.states[i].speeches && r.secs === full.states[i].secs), "speeches and times match the chairs' report");
  ok(wr.states.some((r) => r.secs > 0), "someone has spoken");
  const wh = reportHtml(wr);
  ok(wh.includes("<h2>By State") && wh.includes("<h2>Attendance") && wh.includes("<h2>Activity"), "the wall's report has its sections");
}
console.log(`chamberReport: ${checks} checks passed`);
