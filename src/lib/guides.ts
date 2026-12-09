// Text wrapped in *asterisks* shows in the accent italic, for the words a reader should not miss.
// The guides: short, practical pages for chairs, delegates and organisers. Each is plain data (a heading and paragraphs
// or steps per section), so the pages that show them stay one template. The two procedure guides describe the rules
// as Collex runs them; a conference's own handbook always wins where it differs, and each guide says so.

/** A section: paragraphs, then a table, then numbered steps, then paragraphs after them. A table's first column names
 *  each row (set in bold) unless `rowHead` is false, for a table of equals such as two lists of phrases. */
export type GuideTable = { head: string[]; rows: string[][]; rowHead?: boolean };
export type GuideSection = { id: string; title: string; text?: string[]; table?: GuideTable; steps?: string[]; after?: string[] };
/** `updated` is the day the guide was last checked (yyyy-mm-dd). Guides written before the field existed have none. */
export type Guide = { slug: string; title: string; accent: string; lead: string; for: "Chairs" | "Delegates" | "Organisers"; minutes: number; updated?: string; pdf?: string; sections: GuideSection[] };

export const GUIDES: Guide[] = [
  {
    slug: "chairing-with-committees", title: "Chair a committee on", accent: "Collex", for: "Chairs", minutes: 9, updated: "2026-12-06", pdf: "/files/collex-chairs-guide.pdf",
    lead: "From opening the committee to the final vote, on one laptop and a projector.",
    sections: [
      { id: "before", title: "Before the session", steps: [
        "Log in, open Committees and stay on Start a Committee. Pick the procedure your conference uses: Evatt, Trinity Grammar MUN, Standard, or Custom. Custom runs like Standard, but you choose whether a resolution needs more For than Against or two-thirds of the votes cast. Read the matching guide first: Evatt procedure, Trinity Grammar MUN procedure or Standard procedure.",
        "Type the committee’s name and its topic (for Evatt, its resolution), set the speaking time, and add the member states. Paste a list, or use Add a Group to add a whole group such as the G20 in one go. Press Open Committee.",
        "Under Delegates Follow, leave *On the Display* chosen for a room without devices. Choose On Their Own Devices only if delegates will have phones or laptops in the room.",
        "Press the screen button at the top right of the console (Open Display), drag the new tab to the projector and press Full Screen. It follows the console by itself.",
        "Want to practise first? Under the form, choose a procedure and press Try a Practice Committee. It opens with a sample topic and 12 member states. It counts towards the 20 committees an account can hold, so delete it afterwards: the bin button at the top right of the console, pressed twice.",
      ] },
      { id: "share", title: "Bring in your co-chairs", text: [
        "Every committee is saved to your Collex account, so nothing is lost if a laptop dies. Up to 10 people can join besides the chair who started it, each with a role. A *Head Chair* can do everything, including deleting the committee and changing roles. A *Co-Chair* runs the debate but cannot change roles or delete it. A *Notepasser* can only open the display.",
        "To bring in a co-chair, open Share and press Turn On Sharing under Chairs’ Join Code. Give them the six characters, or press Copy Link. They log in, choose Join a Committee and type the code. *Everyone who joins by code starts as a Notepasser*, so change their role to Co-Chair under People before the session. Or, under People, type the email on their Collex account, choose a role and press Add.",
        "Both chairs can run the console at once from their own laptops. If you both press something at the same moment, Collex keeps both.",
      ] },
      { id: "running", title: "Running debate", steps: [
        "Press Start Roll Call, mark each state Absent, Present, or Present & Voting, then press Begin Debate. A state that is *Present & Voting cannot abstain* on the resolution. A Standard or Custom committee also shows how many states you need for a quorum.",
        "*The navy button always does the next thing.* The top of the sidebar, the Chair’s Script, shows what to say now. Every button on the stage has a key too, set out in Keyboard shortcuts below.",
        "N calls whoever is next: the next state on the speakers’ list, the proposer, seconder or opposer at their turn, or the proposer of the amendment in hand. It does nothing while someone is speaking, so a stray press can’t cut a speech short.",
        "Add states to the speakers’ list as they raise their placards. The menu shows how often each has spoken.",
        "A state arrives late or leaves? The Attendance card under the stage shows who is here. Press Change Attendance and mark the state. A state marked absent comes off every speakers’ list. It can’t be changed during a vote.",
        "In a Standard, Custom or Trinity committee, to give a right of reply, press Right of Reply, choose who it answers and how long it runs, then click the state replying. Whatever was happening waits underneath, paused, and carries on afterwards. The usual time is 20 seconds; change it in Settings under Speaking Times. Evatt has no right of reply, so an Evatt committee has no such button.",
        "While a state has the floor, the Notes box under the stage takes notes on it. They save themselves and *only the chairs ever see them*.",
        "The timer keeps running past 0:00 and shows how far over the speaker is, such as +0:12. Nothing ends until you end it. Use −15s, +15s and Reset to adjust it.",
        "Count placard votes with + and − under For, Against and Abstain. Collex shows Would Pass or Would Fail as you count. Press Record the Result. Overrule lets the chair set the result, and the minutes say so. Reopen the Vote fixes a result recorded too soon.",
        "In a Standard or Custom committee, a state can also Pass in the vote on a resolution, and a For or Against can be With Rights. Before anyone votes, Divide the Question votes on parts of the resolution one at a time. See Standard procedure.",
        "To start a new session, press Retake the Roll under the Attendance card. The earlier roll is kept.",
        "Made a mistake? *Undo takes back your last step*, and Ctrl or ⌘ with Z does the same. Hover over it to see which step. Press again to go further, up to 50 steps, and Redo puts a step back. Each chair can only undo their own steps. Timer presses, marks, notes and settings are never undone.",
      ] },
      { id: "keys", title: "Keyboard shortcuts", text: ["The keys work anywhere on the console except while you are typing in a box. The key for each button is printed on it; Settings can hide them."], table: { head: ["Key", "What it does"], rows: [
        ["Enter", "Presses the navy button: whatever comes next"],
        ["1 to 9", "The stage’s other buttons, in order"],
        ["Space", "Starts or pauses the timer"],
        ["N", "Calls the next speaker"],
        ["E", "Ends the speech"],
        ["Y", "The speaker yields to the chair"],
        ["R", "Gives a right of reply (not in Evatt)"],
        ["⌘ Z, or Ctrl Z on Windows", "Undoes your last step"],
      ] } },
      { id: "display", title: "The display", text: [
        "The display shows the speaker, the timer, the lists and the votes. In Settings, under Display, choose a Light or Dark theme, a Timer or a Clock dial, and whether to show who speaks next along the bottom. Display Background puts a photo behind it.",
        "Under Sounds, the chime on your own laptop when a speaker’s time is up starts on. The display’s chime at the end of a speech, and its warning tone 10 seconds before, start off. *Browsers block sound until someone clicks the page*, so click the display once if its sounds are on.",
        "Anyone on the committee can open the display, a Notepasser included, so a Notepasser’s laptop can drive the projector while both chairs keep the console.",
      ] },
      { id: "marks", title: "Analytics and marks", text: [
        "Analytics counts every speech, point and amendment for you. By State shows each state’s speeches, speaking time, POIs, rights of reply (not in Evatt), amendments and warnings. Activity lists everything newest first. Warnings gives a state a warning with a reason.",
        "In Scores, press Mark beside a state. Mark it *out of 10* for Speaking, Diplomacy, Knowledge and Procedure, and write in two boxes. *Private Notes* are the same notes you keep under the stage, and only the chairs ever see them. *Feedback for the Delegate* is what the delegate reads if you release the marks.",
        "Export PDF, at the top of Analytics, makes a report of the whole session: what each state did, the marks, the notes, the attendance, every vote and motion, and the minutes. It holds your private notes, so keep it among the chairs.",
        "Once the committee is linked to its conference, under Conference in Share, Scores shows Release Marks to Delegates. Each delegate then sees *only their own* mark and your feedback, on their account page. Private Notes are never sent. Changes afterwards stay with the chairs until you press Release the Latest Marks, and Take Marks Back withdraws them.",
      ] },
      { id: "devices", title: "If delegates have devices", text: [
        "Open Share and press Turn On Sharing under Delegates’ Devices. A delegates’ code appears, separate from the chairs’ code. Press Show on Display to put it and a QR code on the display, or Copy Link to send it. Each delegate logs in, scans or types the code, and presses Take This Seat beside their state. Up to three people can sit as one state.",
        "*Only a chair can move a delegate to another seat.* To remove someone, press the cross beside them under Seated in Share; New Code stops them rejoining with the old code. To check each seat first, open the Room tab and set Chairs Approve Seats to “A chair approves each seat first”. New seats then wait under Seat Requests until you press Approve or Decline.",
        "A seated delegate can ask for the floor, raise a point, propose a motion, hand in or sign an amendment, vote, and pass notes. *Nothing a delegate sends changes the committee by itself.* Each request waits under From Delegates’ Devices at the top of Manage until you accept or dismiss it. While a vote is open, Use These Votes copies the delegates’ votes into your count; you still press Record the Result. Chairs can read every note.",
      ] },
      { id: "offline", title: "Working without wifi", text: [
        "Open the console once with wifi first, on the laptop you will use. Then go to Settings: at the bottom it says *Ready to work without wifi on this laptop* when that laptop has kept everything it needs. If it says to open the page once with wifi, do that before the day.",
        "If the connection drops, that laptop keeps running the committee and the Settings tab reads Settings (offline). Your changes are saved on it and sent when it reconnects. The display, opened on the same laptop, keeps up with you.",
        "*Other devices don’t.* Every device syncs through Collex, so with no connection a second chair’s laptop and the delegates’ phones can’t see your changes until both ends are back online. Working without wifi is a backup for a dropped connection, not a way to run the room. If the school wifi is unreliable, run the main laptop from a phone hotspot.",
        "If two chairs change the committee while offline, both sets of changes are combined when they reconnect. The exception: a chair who reloads the page while offline loses their unsent changes if the other chair’s arrive first, and is told so.",
      ] },
      { id: "more", title: "Keep learning", text: [
        "For rulings, keeping time and marking on any procedure, read How to chair a committee. Unsure of a word? See the MUN glossary.",
      ] },
    ],
  },
  {
    slug: "evatt-procedure", title: "Evatt procedure,", accent: "step by step", for: "Chairs", minutes: 6, updated: "2026-11-22",
    lead: "The Security Council format used by UN Youth Australia’s Evatt competition, as Collex runs it.",
    sections: [
      { id: "note", title: "First, a caution", text: ["This is how Collex steps through an Evatt round. Your competition’s own rules and *the President’s ruling come first* wherever they differ. Unsure of a word? See the MUN glossary. For rulings and keeping time, read How to chair a committee."] },
      { id: "glance", title: "At a glance", table: { head: ["Part", "What happens", "How it ends"], rows: [
        ["Opening", "Roll call. The President names the Proposer, the Seconder and any Opposer, and each speaks.", "Each speaker yields to Points of Information or to the chair."],
        ["Caucus", "States negotiate and write amendments. Notes are passed through the chair.", "The President takes the amendments handed in."],
        ["Each amendment", "Read out, a vote on whether to debate it, the mover speaks, then For and Against in turn.", "A vote: more For than Against adopts it."],
        ["Closing", "The Proposer, Seconder and Opposer may each give a closing speech, with no Points of Information.", "A roll-call vote on the resolution."],
      ] } },
      { id: "opening", title: "Opening", steps: [
        "The President welcomes the council and takes the roll call.",
        "The President names the Proposer and the Seconder of the resolution, and an Opposer if a state wishes to oppose.",
        "The Proposer, then the Seconder, then the Opposer each speak. After a speech the President asks how the speaker yields: to Points of Information (a short question, then a short reply, one at a time) or to the chair. A speaker from the speakers’ list can also yield to another country, which speaks next with the time left added to its own.",
        "The negotiation chamber and note-passing *open as the Seconder starts to speak*.",
      ] },
      { id: "debate", title: "Debate", steps: [
        "The council moves into a caucus, where states negotiate and write amendments.",
        "Amendments are handed to the President with their signatories and taken one at a time.",
        "For each amendment: it is read, the council votes on whether to debate it, the state that moved it speaks, then speakers alternate For and Against, and the council votes on adopting it.",
        "A vote on an amendment passes with more For than Against. The President may overrule.",
      ] },
      { id: "closing", title: "Closing and the vote", steps: [
        "When debate is closed, the Proposer, Seconder and Opposer may each give a closing speech. There are no Points of Information in the closing.",
        "The council votes on the resolution by roll call: For, Against or Abstain. A state that answered Present & Voting *must vote For or Against*.",
        "On Collex the resolution is approved when the For votes reach *three-fifths of all the member states* on the committee’s list, rounded up, whether they are present or not. With 15 states that is 9 For votes, and with 13 it is 8. An abstention counts for neither side, and the number needed stays the same.",
      ] },
      { id: "votes", title: "Votes needed", text: ["The resolution needs *three-fifths of every state on the list* to vote For, rounded up. A state that is absent or abstains still counts in the total, so it works like a vote Against."], table: { head: ["States on the list", "For votes needed"], rows: [
        ["9", "6"],
        ["10", "6"],
        ["11", "7"],
        ["12", "8"],
        ["13", "8"],
        ["14", "9"],
        ["15", "9"],
      ] }, after: ["Everything else, an amendment or a vote on whether to debate one, passes with more For than Against."] },
    ],
  },
  {
    slug: "trinity-procedure", title: "Trinity Grammar MUN", accent: "procedure", for: "Chairs", minutes: 6, updated: "2026-11-22",
    lead: "Opening statements, a seen and an unseen resolution, motions and amendments, as Collex runs them.",
    sections: [
      { id: "note", title: "First, a caution", text: ["This follows the rules Collex was built to for Trinity Grammar MUN. *The conference’s handbook for the year comes first* wherever it differs. Unsure of a word? See the MUN glossary. For rulings and keeping time, read How to chair a committee."] },
      { id: "glance", title: "Times and limits", table: { head: ["What", "The rule"], rows: [
        ["Opening statements", "Every state present, in alphabetical order, up to 90 seconds each."],
        ["Resolutions", "Two: one seen before the conference, one unseen. One is debated at a time."],
        ["Moderated caucus", "A topic, a total time and a time per speaker, all set by the state that moves it."],
        ["Extending a caucus", "At most twice, each no longer than the caucus first was."],
        ["Amendment debate", "Ten minutes in all, a minute per speaker, like a moderated caucus."],
        ["Amending a clause again", "Only with full consensus: no votes Against and no abstentions."],
        ["Closing speeches", "After a final unmoderated caucus: the opposer, the co-sponsor, then the proposer."],
      ] } },
      { id: "opening", title: "Opening", steps: [
        "Roll call, then opening statements: every state present speaks in alphabetical order, up to 90 seconds each.",
        "The committee has two resolutions: one seen in advance, one unseen. The chair introduces one at a time.",
        "When a resolution is introduced, its proposer and co-sponsor are named and the chair asks for an opposer. Each of the three speaks.",
      ] },
      { id: "debate", title: "Debate and motions", steps: [
        "States join the speakers’ list for the resolution and speak For or Against.",
        "Any state may raise a motion: a moderated caucus (a topic, a total time and a time per speaker), an unmoderated caucus, an extension (at most twice, and no longer than the caucus was), closing a moderated caucus, or closing debate.",
        "The chair puts motions in order and each is voted on by placard.",
        "An amendment needs a proposer and a seconder, and gathers as many signatories as it can. A clause that has already been amended needs full consensus to be amended again. An amendment’s debate runs like a moderated caucus: ten minutes in all, a minute each.",
        "When delegates have devices, a point of order, personal privilege or procedural inquiry sent from a device is logged in the minutes once the chair accepts it.",
      ] },
      { id: "closing", title: "Closing and the vote", steps: [
        "After debate closes there is one final unmoderated caucus, then closing speeches: the opposer first, then the co-sponsor, then the proposer.",
        "The vote is by roll call. A resolution passes with *more For than Against*; abstentions count for neither.",
        "The committee then returns to choose its next resolution. For a new session, such as the next day, press Retake the Roll on the Choosing a Resolution screen and the earlier roll is kept.",
      ] },
      { id: "votes", title: "What each vote needs", table: { head: ["Vote", "How it is taken", "Passes with"], rows: [
        ["A motion", "By placard, in the order the chair chooses", "More For than Against"],
        ["An amendment", "By placard or roll call", "More For than Against"],
        ["The resolution", "By roll call", "More For than Against. Abstentions count for neither side."],
      ] } },
    ],
  },
  {
    slug: "standard-procedure", title: "Standard procedure,", accent: "step by step", for: "Chairs", minutes: 9, updated: "2026-11-22",
    lead: "Roll call, caucuses, motions, amendments and a roll-call vote, in the THIMUN and Harvard style, as Collex runs it.",
    sections: [
      { id: "note", title: "First, a caution", text: [
        "School conferences vary, so *your conference’s handbook comes first* wherever it differs, and *the chair’s ruling is final*. This is how Collex steps through a Standard committee. A Custom committee runs the same way. Unsure of a word? See the MUN glossary. For rulings and keeping time, read How to chair a committee.",
      ] },
      { id: "times", title: "Times at a glance", text: ["These are the times Collex starts with. The chairs can change most of them in Settings, to match the handbook."], table: { head: ["What", "Time"], rows: [
        ["Opening statement", "Up to 90 seconds, each state in alphabetical order"],
        ["Speech from the speakers’ list", "The committee’s time per speaker"],
        ["Point of Information", "30 seconds to ask, 30 seconds to reply"],
        ["Moderated caucus", "Up to 20 minutes in all, at least 5 seconds a speaker"],
        ["Unmoderated caucus", "30 seconds to 20 minutes"],
        ["Introducing a draft", "90 seconds each for the proposer, co-sponsor and opposer, then a 5-minute unmoderated caucus"],
        ["Amendment debate", "10 minutes in all, 1 minute each"],
        ["Final unmoderated caucus", "4 minutes"],
        ["Closing speeches", "2 minutes each"],
        ["Explanation of vote", "Up to 30 seconds"],
      ] } },
      { id: "roll", title: "Roll call and quorum", steps: [
        "Take the roll: mark each state Absent, Present, or Present & Voting. A state that is Present & Voting can’t abstain on a resolution.",
        "Quorum is the number of states that must be in the room. To open debate, a third of the member states, rounded up. To vote on a resolution, a majority of them: half plus one. Collex warns you when the room is short, but the chair can still carry on.",
      ], table: { head: ["Member states", "To open debate", "To vote on a resolution"], rows: [
        ["10", "4", "6"],
        ["12", "4", "7"],
        ["15", "5", "8"],
        ["20", "7", "11"],
        ["26", "9", "14"],
      ] } },
      { id: "opening", title: "The topic and the agenda", steps: [
        "The topic is set when the committee is made. Draft resolutions go into the Resolutions panel, with a title each, as the chairs receive them.",
        "After Begin Debate, each state that is present gives an opening statement, in alphabetical order, up to 90 seconds each. The chair presses Finish the Statements to move on.",
        "Debate then starts on the general speakers’ list. A state joins it with or without saying For or Against. Debate on a draft starts when the chair presses Introduce beside it.",
      ] },
      { id: "speaking", title: "Speakers, yields and points", steps: [
        "The chair calls the next state on the list. A speech is as long as the time per speaker the committee was given, which the chairs can change in Settings.",
        "After a speech the speaker yields. They can yield to Points of Information, to the chair, or to another country, which speaks next and gets the time left added to its own.",
        "A Point of Information is a short question. The chair picks the state, which has 30 seconds to ask. The speaker has 30 seconds to reply. Points are taken one at a time until the chair ends them. There are none in closing speeches.",
        "A point of order, personal privilege or inquiry is the chair’s to answer on the spot. When delegates have devices, one sent from a device is logged in the minutes once the chair accepts it.",
      ] },
      { id: "caucus", title: "Caucuses", steps: [
        "A moderated caucus has a topic, a total time of at most 20 minutes, and a time per speaker. Each speaker gets at least 5 seconds, and the speaker time must fit into the total evenly, such as 10 minutes at 1 minute. The chair calls speakers from the caucus’s own list. The general list waits, and comes back afterwards.",
        "An unmoderated caucus is 30 seconds to 20 minutes. Delegates move around and talk freely.",
        "A caucus can be extended twice at most. Each extension is no longer than the caucus first was, and it can only be moved once the caucus’s time has run out.",
        "A moderated caucus can be closed once its last three speakers have finished.",
      ] },
      { id: "motions", title: "Motions", steps: [
        "Any state can raise a motion. The chair adds it under Add a Motion. Collex lines up waiting motions in order of precedence, the most disruptive first. The chair can still move one by hand.",
        "Only For votes count towards the number needed, so an abstention doesn’t help a motion pass. Close debate can only be moved during the debate on a resolution. If a motion passes, Collex carries it out.",
      ] },
      { id: "order", title: "Which motion goes first", text: ["When several motions are waiting, the most disruptive is voted on first. When two are the same kind, the longer caucus goes first, then the one raised first. Each is put to a placard vote, and a state counts as present unless it is marked Absent."], table: { head: ["Order", "Motion", "Needs"], rows: [
        ["1", "Unmoderated caucus", "A majority of the states present"],
        ["2", "Extend the caucus", "A majority of the states present"],
        ["3", "Moderated caucus", "A majority of the states present"],
        ["4", "Close the moderated caucus", "A majority of the states present"],
        ["5", "Close debate", "*Two-thirds* of the states present"],
      ] }, after: ["A majority is more than half. With 9 present that is 5, with 12 it is 7, and with 15 it is 8. Two-thirds is rounded up: 6 of 9, 8 of 12, 10 of 15. Collex shows the number needed on each motion."] },
      { id: "resolutions", title: "Draft resolutions and amendments", steps: [
        "To introduce a draft, the chair picks a proposer and a co-sponsor, who must be different states, and an opposer if a state wishes to oppose. Each speaks: proposer, co-sponsor, then opposer, 90 seconds each unless the chairs change it. A 5-minute unmoderated caucus then opens the debate.",
        "The debate on the resolution runs from a speakers’ list with For and Against. Collex calls the other side after each speech where it can.",
        "An amendment is handed to the chair with a proposer, a seconder, the clause, whether it amends, strikes or adds, its wording, and as many co-sponsors as it can gather. A clause that has already been amended can only be amended again with full consensus, no votes against and no abstentions.",
        "The chair takes one amendment at a time, in the order they choose, and reads it out. The committee votes on whether to debate it. If not, it goes straight to the vote. The chair can also rule an amendment invalid.",
        "An amendment’s debate is a moderated caucus: ten minutes in all and a minute each, unless the chairs change it. The proposer speaks first.",
        "While an amendment is debated, one state can move an *amendment to the amendment*. Only one at a time, and none to that one. It has its own speakers’ list and is voted on first. If it passes, the amendment’s wording changes to the new wording. Then the debate on the amendment goes on and the amendment is voted on.",
        "An amendment passes with more For than Against, by placard or by roll call. Debate on the resolution then carries on.",
      ] },
      { id: "closing", title: "Closing debate and the vote", steps: [
        "Once debate is closed, the chair can hold a final unmoderated caucus of 4 minutes. Then come the closing speeches: opposer, co-sponsor, then proposer, 2 minutes each unless the chairs change it.",
        "Voting is by roll call. Each state present gives one of the answers in the table below. Collex warns if fewer than half plus one of the states are present, but the chair can go on.",
        "Before anyone has voted, a state can move to *divide the question*. The chair presses Divide the Question and types each part on its own line, such as Operative Clause 3. Each part is voted on in turn, and a part that fails is struck. The rest is then voted on as a whole. Undo the Division works until the first part’s vote begins.",
        "The resolution passes with more For than Against, and abstentions count for neither. A Custom committee can instead need two-thirds of the votes cast. The chair presses Record the Result once every state has answered.",
        "Then Back to the Resolutions for the next draft, or End the Committee. Reopen the Vote fixes a result recorded too soon.",
        "A new session, such as after lunch or the next day, starts with Retake the Roll on the general speakers’ list. The new roll replaces the old, which is kept.",
      ] },
      { id: "answers", title: "The answers in a roll-call vote", table: { head: ["Answer", "Counts as", "The rule"], rows: [
        ["For", "For", "Any state present can give it."],
        ["Against", "Against", "Any state present can give it."],
        ["Abstain", "Neither side", "Not allowed for a state that answered Present & Voting."],
        ["Pass", "Nothing yet", "Asked again once everyone else has answered, and must then vote For or Against. A state can pass only once."],
        ["For or Against *With Rights*", "An ordinary For or Against", "After the result, it may explain its vote for up to 30 seconds, or the chair can skip it."],
      ] } },
    ],
  },
  {
    slug: "your-first-conference", title: "Your first", accent: "MUN conference", for: "Delegates", minutes: 6,
    lead: "What actually happens on the day, and how to be ready for it.",
    sections: [
      { id: "what", title: "What you are doing", text: [
        "*You represent a country, not yourself.* Your job is to argue for what that country would want, find others who want something similar, and get a resolution passed that your country can live with.",
        "Nobody expects a first-timer to dominate. Chairs notice delegates who speak up early, stay in character, and help others get their ideas into the resolution.",
      ] },
      { id: "day-shape", title: "The shape of the day", text: ["Times differ, but most school conferences run in this order. The conference’s page and the organisers’ email give the real times."], table: { head: ["Part of the day", "What happens"], rows: [
        ["Arrival", "Sign in, collect your placard and name tag, and find your committee room."],
        ["Opening ceremony", "Speeches from the Secretary-General and guests, with everyone together."],
        ["Roll call and opening speeches", "The chair takes the roll, then each country gives a short opening statement."],
        ["Debate and caucuses", "Most of the day: speeches, moderated and unmoderated caucuses, and writing the resolution."],
        ["Lunch", "A real break. Many deals are made here too."],
        ["Amendments and voting", "Changes to the resolution, then the final vote."],
        ["Closing ceremony", "Thanks, and awards if the conference gives them."],
      ] } },
      { id: "before", title: "The week before", steps: [
        "Read the background guide for your committee twice. It is on the conference’s Collex page once the organisers release it.",
        "Find out three things about your country: who its allies are, what it has said about this topic, and what it will never agree to.",
        "Write a 60-second opening speech: who you are, the one thing your country cares most about, and one thing you want the committee to do.",
        "Check the dress code and the start time on the conference’s page. Follow the conference on Collex to be emailed before each deadline.",
        "Check what it costs and what to pack. The guide *What to wear, what to bring and what it costs* has a list, and a sheet for your parents is on each conference’s page.",
      ] },
      { id: "day", title: "On the day", steps: [
        "At roll call, answer “Present” or “Present and Voting”. Present and Voting means *you give up the right to abstain*.",
        "Put your placard up for the speakers’ list early. The first few speeches are the easiest to give, because nobody has said your points yet.",
        "In unmoderated caucus, walk to the delegates who agreed with you and start writing clauses together. *This is where most of the real work happens.*",
        "If you disagree with a clause, write an amendment and find signatories for it rather than only speaking against it.",
        "Vote the way your country would, even when you personally disagree.",
      ] },
      { id: "words", title: "Words you will hear", text: ["The six you need on your first day. The MUN glossary has the rest."], table: { head: ["Word", "What it means"], rows: [
        ["Point of information", "A short question to the speaker, after their speech."],
        ["Point of order", "You think a rule has been broken."],
        ["Motion", "A request to the chair to do something, such as start a caucus."],
        ["Moderated caucus", "Short speeches on one narrow question."],
        ["Unmoderated caucus", "Everyone gets up and negotiates."],
        ["Sponsor and signatory", "A sponsor wrote the resolution. A signatory wants it debated."],
      ] } },
    ],
  },
  {
    slug: "writing-a-resolution", title: "How to write a", accent: "resolution", for: "Delegates", minutes: 6,
    lead: "The format chairs expect, clause by clause.",
    sections: [
      { id: "shape", title: "The shape", text: ["*A resolution is one long sentence.* It opens with the committee’s name, gives its reasons in preambulatory clauses, then says what should be done in operative clauses. Above it, a heading names the committee, the topic, the sponsors and the signatories."], table: { head: ["Part", "Starts with", "Ends with"], rows: [
        ["Committee", "Its name: “The General Assembly,”", "A comma"],
        ["Preambulatory clause", "A phrase in italics, such as *Recalling*", "A comma"],
        ["Operative clause", "A number, then an underlined verb, such as 1. Urges", "A semicolon. The last one ends with a full stop."],
        ["Sub-clause", "A letter: (a), (b), (c)", "A comma, the last one a semicolon"],
      ] } },
      { id: "pre", title: "Preambulatory clauses", text: ["These say why the committee is acting: earlier resolutions, facts and concerns. They are not voted on one by one and rarely amended, so keep them short and accurate. *Cite a real resolution* if you can, by its number."] },
      { id: "op", title: "Operative clauses", text: ["These are the actions, and they are what the committee argues about. *Make each clause do one thing*, and say who does it, what they do, and how it is paid for or checked. Sub-clauses carry the detail."] },
      { id: "phrases", title: "Phrases to start a clause", table: { head: ["Preambulatory", "Operative"], rows: [
        ["Alarmed by", "Calls upon"],
        ["Bearing in mind", "Encourages"],
        ["Deeply concerned by", "Recommends"],
        ["Emphasising", "Requests"],
        ["Noting with concern", "Supports"],
        ["Recalling", "Urges"],
        ["Recognising", "Invites"],
        ["Reaffirming", "Decides"],
        ["Welcoming", "Further requests"],
      ], rowHead: false }, after: ["Strong words such as *Condemns* and *Demands* are usually left to the Security Council. Only the Security Council can make a decision that binds every member state."] },
      { id: "example", title: "A short example", text: ["The General Assembly,", "*Recalling* its resolution 70/1, which set the Sustainable Development Goals,", "*Deeply concerned* that one in four people still lack safe drinking water,", "1. Urges member states to publish a plan for safe water in every school by 2030;", "2. Calls upon donor countries to fund that plan in the least developed countries, through:", "(a) grants rather than loans,", "(b) a yearly report to the General Assembly on what was spent;", "3. Requests the Secretary-General to report on progress at the next session."] },
      { id: "tips", title: "What makes one pass", steps: [
        "*Get signatories early.* A draft with many signatures is debated first and looks like the room’s work rather than yours.",
        "Borrow the other bloc’s best clause. It costs you little and wins their votes.",
        "Avoid anything your own country would never sign. Chairs notice when a delegate breaks policy to win.",
        "Read it aloud once. If you run out of breath, split the clause.",
      ] },
    ],
  },
  {
    slug: "running-a-school-conference", title: "Run a school", accent: "MUN conference", for: "Organisers", minutes: 7,
    lead: "A checklist from the first approval to the closing ceremony.",
    sections: [
      { id: "early", title: "Three to six months out", steps: [
        "Get approval from your school’s executive, with a date, a venue, a teacher in charge and a budget.",
        "*Check the date* against the Collex calendar so you don’t land on another conference’s weekend.",
        "Choose your procedure and your committees, and appoint a secretariat: at least a Secretary-General, someone for delegates, someone for chairs and someone for logistics.",
        "List the conference on Collex. A listing can go up with only a date and a host; add the rest as you decide it.",
      ] },
      { id: "team", title: "Who does what", text: ["Small conferences combine these. What matters is that every job has a name next to it."], table: { head: ["Role", "Looks after"], rows: [
        ["Teacher in charge", "Approval, duty of care, money and the venue booking."],
        ["Secretary-General", "The whole conference, the opening and closing speeches, and rulings appealed by a committee."],
        ["Deputy Secretary-General", "The day itself, so the Secretary-General can be everywhere."],
        ["Delegate affairs", "Registrations, allocations of committees and countries, and emails to delegates and teachers."],
        ["Chair affairs", "Choosing and training chairs, and checking every background guide."],
        ["Logistics", "Rooms, placards, printing, food, signs and the timetable."],
      ] } },
      { id: "costs", title: "What to budget for", table: { head: ["Item", "Note"], rows: [
        ["Venue", "Often free at your own school. Check the cost of security and cleaning on a weekend."],
        ["Food", "Lunch and water for delegates, chairs and staff, unless delegates bring their own."],
        ["Printing", "Placards, name tags, country lists and spare copies of each background guide."],
        ["Awards", "Certificates, and gavels or trophies if you give them."],
      ] }, after: ["Set the delegate fee after the budget, not before. On Collex, the listing shows the fee and who to pay; Collex never handles the money."] },
      { id: "middle", title: "One to three months out", steps: [
        "Open chair applications first, then delegate registration. Turn on registrations or applications on Collex, or link your own form.",
        "Write the background guides and upload them to the listing. Everyone following the conference is emailed when they appear.",
        "Add your key dates. Followers are reminded three days and one day before each.",
      ] },
      { id: "late", title: "The last month", steps: [
        "Accept delegates and allocate committees and countries from the Manage page, then email everyone their allocation in one go.",
        "*Send one email with everything for the day:* arrival time, room, dress and what to bring.",
        "Have each chair set up their committee under Committees and link it to the conference, so you can follow every room from the Manage page.",
        "Print placards and a paper copy of every country list, *in case the projector fails*.",
      ] },
      { id: "day", title: "On the day and after", steps: [
        "Keep the Manage page open on one laptop: it shows *what every committee is doing* right now.",
        "Thank your chairs and staff by name at the closing ceremony.",
        "Within a week, write down what you would change. Next year’s secretariat will need it.",
      ] },
    ],
  },
  {
    slug: "how-to-chair", title: "How to chair a", accent: "committee", for: "Chairs", minutes: 7, updated: "2026-11-22",
    lead: "Preparing, running debate fairly, ruling, keeping time and marking. For any procedure, on paper or on Collex.",
    sections: [
      { id: "note", title: "First, a caution", text: [
        "Every conference has its own rules for chairs. *The handbook and the secretariat come first* wherever they differ from this guide. To run the committee on a laptop, read Chair a committee on Collex as well.",
      ] },
      { id: "before", title: "Before the conference", steps: [
        "Read the background guide you or your co-chair wrote, then read it again as a delegate would. Note the three or four questions the committee has to answer.",
        "Learn the procedure well enough to run it without the handbook open: which motions exist, what order they go in, and what each vote needs to pass. Collex has a guide for each: Evatt procedure, Trinity Grammar MUN procedure and Standard procedure.",
        "Agree with your co-chair who calls speakers, who keeps time and who takes notes. Swap halfway through the day.",
        "Plan the day in blocks: roll call and opening speeches, debate, caucuses, voting. Know when lunch is and when the room must be empty.",
        "Print the country list and a few spare placards, *in case the projector fails*.",
      ] },
      { id: "fair", title: "Running debate fairly", steps: [
        "Explain the rules in two minutes at the start, and say that first-timers can ask you anything during a caucus.",
        "Keep a tally of who has spoken. When several placards go up, *choose the delegate who has spoken least*.",
        "Alternate speakers For and Against where the procedure allows, so one side does not fill the speakers’ list.",
        "Call delegates by their country’s name, never their own. It keeps the room formal and keeps you from favouring friends.",
        "Stay neutral. Your face and your tone should not show whether you agree with a speech.",
      ] },
      { id: "rulings", title: "Rulings", text: [
        "When a motion or point comes up, decide quickly and say why in one sentence: “That motion is out of order, because debate on this amendment is already closed.”",
        "*Be consistent.* If you allowed a motion from one delegate, allow the same motion from the next. If you are unsure, take a short pause, check the handbook with your co-chair, and rule. If a delegate still disagrees, the secretariat decides, not an argument on the floor.",
      ] },
      { id: "points", title: "Points, and what to do", table: { head: ["Point", "What it is for", "What you do"], rows: [
        ["Personal privilege", "Something stops a delegate taking part, such as not hearing.", "Deal with it at once: ask the speaker to speak up, or fix the room."],
        ["Point of order", "A delegate thinks a rule was broken.", "Check, then rule in one sentence. If you were wrong, say so and carry on."],
        ["Parliamentary inquiry", "A question about the rules.", "Answer it briefly, between speeches."],
        ["Point of information", "A question to the speaker.", "Only once the speaker yields to points. One question each, and keep it a question."],
        ["Right of reply", "An answer to a speech that insulted a country.", "Grant it only for a real insult, not for disagreement. Keep it short."],
      ] } },
      { id: "time", title: "Keeping time", steps: [
        "Tell the speaker their time before they start, and tap the gavel or desk once when ten seconds are left.",
        "When time is up, thank the speaker and move on. Letting one delegate run over is unfair to the next.",
        "Keep caucuses to the time voted for. Extend one only when a motion to extend passes.",
        "Leave at least twenty minutes for voting. A resolution that runs out of time is the most common way a committee ends badly.",
      ] },
      { id: "marks", title: "Marking", text: [
        "If your conference asks chairs to mark delegates, use its criteria and *take notes all day*, not only at the end. A line per speech is enough: country, what they said, and whether it moved the debate.",
        "Mark what delegates did, not how confident they looked. A quiet delegate who wrote the clause everyone voted for has done more than a loud one who repeated the background guide. Keep marks between the chairs.",
      ] },
      { id: "rooms", title: "A quiet room and a rowdy one", text: [
        "*A quiet room* needs smaller questions. Suggest a moderated caucus on one narrow point, such as who pays for a proposal, with short speaking times. In an unmoderated caucus, give the room a task: each bloc reports back with one clause in ten minutes.",
        "*A rowdy room* needs you to be calmer than it is. Wait for silence before you speak, use the gavel once rather than many times, and remind the room that notes and speeches go through the chair. Talk to a disruptive delegate quietly during a break, and bring in the secretariat if it continues.",
      ] },
    ],
  },
  {
    slug: "mun-glossary", title: "MUN", accent: "glossary", for: "Delegates", minutes: 8, updated: "2026-11-22",
    lead: "The words you will hear in committee, as Sydney school conferences use them.",
    sections: [
      { id: "note", title: "First, a caution", text: ["Conferences use these words in slightly different ways. *The conference’s handbook comes first* wherever it differs. Where UN Youth Australia’s Evatt competition uses its own word, the last table gives it."] },
      { id: "room", title: "People and the room", table: { head: ["Word", "What it means"], rows: [
        ["Chair", "The student who runs the committee: calls speakers, keeps time and rules on points and motions. Most committees have two, sometimes with a director."],
        ["Dais", "The front table where the chairs sit."],
        ["Secretariat", "The students who run the whole conference, led by the *Secretary-General*. An argument with a chair’s ruling goes to them."],
        ["Delegate", "You. You speak for one country, called a *member state* or a *delegation*. Two or three delegates can share one country."],
        ["Placard", "The card with your country’s name. Raise it to speak, to vote and to be counted at roll call."],
        ["Background guide", "What the chairs write about the topic before the conference. Read it first, twice."],
        ["Bloc", "A group of countries that agree on the topic and work together, often by region."],
        ["Gavel", "The chair’s hammer, or a tap on the desk, to bring the room to order or mark ten seconds left."],
        ["Note passing", "Short written notes between delegates, carried through the chair or a page. Chairs can read them."],
      ] } },
      { id: "debate", title: "Debate", table: { head: ["Word", "What it means"], rows: [
        ["Roll call", "The chair reads each country’s name. Answer “Present”, or “Present and Voting”, which means you can’t abstain on the resolution."],
        ["Quorum", "How many countries must be in the room to debate or vote, often a third to open debate and half plus one to vote."],
        ["Opening statement", "A short first speech from each country, often 60 to 90 seconds, saying where it stands."],
        ["Speakers’ list", "The order in which countries give formal speeches. Raise your placard when the chair asks who wants to be added."],
        ["Moderated caucus", "Short speeches on one narrow question, with a set total time and time per speaker. The chair picks each speaker."],
        ["Unmoderated caucus", "Everyone leaves their seats to negotiate and write clauses. Most of the real work happens here."],
        ["Yield", "What you do with time left at the end of a speech: to points of information, to the chair (ending your turn) or, at some conferences, to another country."],
        ["Right of reply", "A short answer to a speech that insulted your country, not one you just disagree with. The chair decides whether to grant it."],
      ] } },
      { id: "points", title: "Points", text: ["A point is raised with your placard and the word “Point”. Say which one, then wait for the chair."], table: { head: ["Point", "When to use it", "An example"], rows: [
        ["Point of information", "A short question to a speaker about their speech, once they yield to points.", "“Is the delegate aware that the fund in clause 3 has no donors yet?”"],
        ["Point of order", "You think the chair or a delegate has broken the rules of procedure.", "“The delegate’s time had already ended.”"],
        ["Point of personal privilege", "Something stops you taking part, such as not being able to hear.", "“Could the delegate speak up? We can’t hear at the back.”"],
        ["Point of parliamentary inquiry", "A question to the chair about the rules. Also called a procedural inquiry.", "“Can we vote on clause 4 on its own?”"],
      ] } },
      { id: "motions", title: "Motions", text: ["A motion asks the committee to do something. The chair asks for motions, a country proposes one, and most are put to a vote."], table: { head: ["Word", "What it means"], rows: [
        ["Motion for a moderated caucus", "Propose a topic, a total time and a time per speaker: “Fiji moves for a ten-minute moderated caucus on funding, one minute per speaker.”"],
        ["Motion for an unmoderated caucus", "Propose a total time for free negotiation."],
        ["Motion to extend", "Add time to the caucus that just ended."],
        ["Motion to close debate", "End debate and move to the vote. It usually needs two-thirds."],
        ["Motion to divide the question", "Vote on parts of a resolution separately before voting on the whole."],
        ["Suspend and adjourn", "Suspend pauses the session, for lunch or the end of the day. Adjourn ends it for the conference."],
      ] } },
      { id: "writing", title: "Writing", table: { head: ["Word", "What it means"], rows: [
        ["Position paper", "A short paper setting out your country’s view before the conference. Not every conference asks for one."],
        ["Working paper", "A bloc’s early ideas, before they become a draft resolution."],
        ["Draft resolution", "The full document the committee debates and votes on. Once it passes it is a *resolution*."],
        ["Preambulatory clause", "A clause at the start that gives a reason or a fact. It begins with a phrase like Recalling or Noting, in italics, and ends with a comma."],
        ["Operative clause", "A numbered clause that says what should be done. It begins with a verb like Urges or Calls upon, underlined, and ends with a semicolon."],
        ["Sponsor", "A country that wrote the resolution. Some conferences call the main ones the *proposer* and *co-sponsor*."],
        ["Signatory", "A country that wants a draft debated. Signing doesn’t mean it has to vote For."],
        ["Amendment", "A change to a clause: add, strike or replace words. A *friendly* amendment has every sponsor’s agreement and goes straight in; an *unfriendly* one is debated and voted on."],
      ] } },
      { id: "voting", title: "Voting", table: { head: ["Word", "What it means"], rows: [
        ["Simple majority", "More than half: 8 of 15. Most motions need it."],
        ["Two-thirds majority", "At least two-thirds, rounded up: 10 of 15. Usually for closing debate."],
        ["Abstain", "Vote neither For nor Against. Not allowed if you answered Present and Voting."],
        ["Pass", "Skip your turn in a roll-call vote. You are asked again at the end and must then vote For or Against."],
        ["With rights", "A vote For or Against, with the right to explain it after the result."],
        ["Roll-call vote", "The chair reads each country’s name and it answers aloud, so every vote is on the record."],
      ] } },
      { id: "evatt", title: "Where Evatt differs", text: ["Evatt is UN Youth Australia’s Security Council competition. Its rules for amendments and voting are in the Evatt procedure guide and the competition’s rules."], table: { head: ["In Evatt", "Elsewhere"], rows: [
        ["President", "The chair"],
        ["Proposer", "The main sponsor of the resolution"],
        ["Seconder", "The co-sponsor"],
        ["Opposer", "A state that speaks against the resolution at the start"],
        ["Negotiation chamber", "The unmoderated caucus, where amendments are written"],
      ] } },
    ],
  },
  {
    slug: "position-paper", title: "Research your country and write a", accent: "position paper", for: "Delegates", minutes: 7, updated: "2026-11-22",
    lead: "Where to look, what to write down, and a simple shape for the paper.",
    sections: [
      { id: "start", title: "Start with the background guide", steps: [
        "Read your committee’s background guide once to understand the topic, then again with a pen. Mark every question it asks the committee.",
        "Write the topic as one line at the top of your notes, so you don’t drift into research you won’t use.",
      ] },
      { id: "country", title: "Know your country", steps: [
        "Write down the basics: its region, its government, its biggest trading partners and the groups it belongs to, such as the African Union or ASEAN.",
        "Find out how the topic affects your country *at home*. A country with a long coastline thinks about rising seas differently from one without.",
        "Find its friends and rivals on this topic. These are the countries you will caucus with, and against.",
      ] },
      { id: "position", title: "Find its position", steps: [
        "Search the UN Digital Library for your country’s name and the topic. *Voting records show what a country actually did*, which matters more than what it said.",
        "Read your country’s speech at the UN General Assembly’s General Debate. It is on the UN website and usually names the issues the country cares about.",
        "Check its foreign ministry’s website for statements on the topic.",
        "Use reliable sources: the UN, governments, and well-known news organisations. If you use Wikipedia, use it to find sources, then read those.",
      ] },
      { id: "sources", title: "Where to look", table: { head: ["Source", "What it gives you"], rows: [
        ["The background guide", "The topic, the questions the committee must answer, and the sources the chairs used."],
        ["UN Digital Library", "Past resolutions on the topic, and how your country voted on each."],
        ["UN General Debate statements", "Your country’s yearly speech to the General Assembly, with the issues it cares about."],
        ["Your country’s mission to the UN", "Its statements in UN committees, often on the exact topic."],
        ["Its foreign ministry", "Official positions and recent agreements."],
        ["UN agencies", "Facts and figures: the WHO on health, UNHCR on refugees, UNEP on the environment."],
      ] } },
      { id: "paper", title: "Write the paper", text: [
        "Conferences set their own format, length and due date, so check the handbook and the key dates on the conference’s page. If there is no set format, aim for one page in this shape:",
      ], steps: [
        "Heading: your country, your committee and the topic.",
        "Background: two or three sentences on the problem and how it affects your country.",
        "Position: what your country believes and what it has done, with one or two facts.",
        "Proposals: two or three specific things your country wants the committee to do. *These become your clauses* on the day.",
        "List your sources at the end. Write it in your own words, as your country, not as yourself.",
      ] },
      { id: "use", title: "Use it on the day", text: [
        "Bring a copy. Your opening speech is your Position paragraph cut to a minute, and your Proposals are what you take into the first unmoderated caucus.",
      ] },
    ],
  },
  {
    slug: "public-speaking", title: "Public speaking and your", accent: "first speech", for: "Delegates", minutes: 6, updated: "2026-11-22",
    lead: "How to structure a speech, a 60-second template, and how to handle points of information.",
    sections: [
      { id: "shape", title: "The shape of a speech", text: [
        "*Every good MUN speech does three things*: says where your country stands, gives one reason or fact, and asks the committee to do something. Anything else is extra.",
        "Address the chair first (“Honourable Chair, fellow delegates”), speak as your country (“Fiji believes”, not “I think”), and end clearly so the chair knows you have finished.",
      ] },
      { id: "template", title: "A 60-second template", steps: [
        "0 to 10 seconds: greet the chair and committee, and name your country.",
        "10 to 30 seconds: your country’s position, and one fact that shows why it matters to you.",
        "30 to 50 seconds: one specific proposal for the committee. Say who would do it and how.",
        "50 to 60 seconds: a closing line, then yield to points of information or to the chair.",
      ] },
      { id: "phrases", title: "Words for each moment", table: { head: ["Moment", "What you can say"], rows: [
        ["Opening", "“Honourable Chair, fellow delegates. Fiji believes…”"],
        ["A proposal", "“Fiji calls on this committee to…”"],
        ["Yielding", "“Fiji yields its time to points of information.” Or “…to the chair.”"],
        ["Asking a point", "“Is the delegate aware that…?”"],
        ["A point you can’t answer", "“Fiji would welcome discussing that in caucus.”"],
        ["Moving a motion", "“Fiji moves for a ten-minute moderated caucus on funding, one minute per speaker.”"],
      ] } },
      { id: "delivery", title: "Delivery", steps: [
        "Write your first sentence word for word. *Once that is out, the rest is easier.*",
        "Put the rest on a card as dot points, not full sentences, so you look up while you speak.",
        "Speak more slowly than feels normal, and pause after your key fact.",
        "Stand still, with both feet on the floor. Hold the card low.",
        "Put your placard up early. The first few speeches are the easiest, because nobody has used your points yet.",
      ] },
      { id: "poi", title: "Points of information", text: [
        "*Asking one*: stand when the chair calls for points, wait to be chosen, and ask one short question that ends with a question mark. “Does the delegate of Brazil agree that…” works. A speech of your own does not.",
        "*Answering one*: thank the delegate, answer in a sentence or two, and stop. If you don’t know, say your country will be happy to discuss it in caucus. That is a real answer, not a failure.",
        "Whether points of information are allowed, and when, depends on the procedure. In Evatt they come after a speech when the speaker yields to them.",
      ] },
      { id: "practise", title: "Practice", text: [
        "Time yourself out loud at least twice. Collex has a speech timer with practice topics on the Practice page, and it needs no account.",
      ] },
    ],
  },
  {
    slug: "what-to-wear-bring-cost", title: "What to wear, what to bring and", accent: "what it costs", for: "Delegates", minutes: 5, updated: "2026-11-22",
    lead: "For students and parents: dress, a packing list, and where to find the costs.",
    sections: [
      { id: "wear", title: "What to wear", text: [
        "Each conference sets its own rule, so check its page or the organisers’ email before you buy anything. Most Sydney school conferences ask for one of these:",
      ], table: { head: ["The conference says", "It usually means"], rows: [
        ["Full school uniform", "Your school’s formal uniform, with the blazer if your school has one."],
        ["Business attire", "A suit jacket or blazer, a collared shirt, formal trousers or a skirt, and closed shoes."],
        ["Nothing", "Ask the organisers. Full school uniform is the safe choice."],
      ] }, after: [
        "Wear shoes you can stand in for a day. Committee rooms can be cold, so bring a layer that fits the dress code.",
      ] },
      { id: "bring", title: "What to bring", steps: [
        "The background guide and your position paper, printed or saved where you can open them without internet.",
        "Your research notes and speech cards.",
        "Pens, paper and sticky notes. Delegates pass a lot of notes.",
        "A laptop and charger, *only if the conference allows devices*. Some are device-free.",
        "Lunch, snacks and a water bottle, unless the conference says food is provided.",
        "Any medication you need, and your signed permission note if your school asks for one.",
      ] },
      { id: "cost", title: "What it costs", text: [
        "*Costs vary a lot.* Some conferences are free, and others charge a fee per delegate or per school delegation. Look for Delegate fee on the conference’s Collex page. If it says to be announced, email the contact on the same page.",
        "Fees are paid to the conference or through your school, never through Collex. Usually a teacher collects them and registers the school’s delegation. Also allow for travel to the venue, food if it is not included, and anything you need for the dress code.",
      ] },
      { id: "parents", title: "For parents", text: [
        "Each conference page has a one-page sheet to print, with the dates, venue, host, contact and a place to sign. The teachers and parents page explains who runs Collex and what it collects about students.",
      ] },
    ],
  },
];

export const guideBySlug = (slug: string) => GUIDES.find((g) => g.slug === slug);
