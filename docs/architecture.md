# Fallback: architecture

Version 3.0, 2026-12-27. Status: design approved, wording still a draft. It includes the fixes from the project's own reviews, the last one on the working build (26 December). Nobody outside the project has reviewed it.

**Planned** marks a part that isn't live yet, with its step in [phase 9 of the plan](implementation-plan.md#phase-9-answers-to-the-review). Everything else describes the live site. Take the mark away when the part's test passes (QR-44).

This document shows how the parts of Fallback work together, from the first click to the final verdict. The [requirements](requirements.md) say what it must do, and the [specification](specification.md) lists the technology. Section 15 gives the reasons behind the main decisions. If they disagree, the requirements win.

## 1. The system at a glance

```mermaid
flowchart TB
  V(["Visitor"])
  subgraph B["Visitor's browser, on the Fallback site"]
    UI["Page: set-up, approval cards, verdict"]
    CORE["Core rules: who to ask, verdict"]
    ASK["Asker: one company at a time"]
    AG["Lead and challenger agents, on the challenge runtime"]
  end
  subgraph S["Company sites, each on its own host"]
    M["Main supplier"]
    K["Two backup suppliers"]
    T["Telecom T"]
    U["Telecom U"]
    P["Any pasted supplier"]
  end
  L["Model: our free proxy, or the visitor's own provider"]
  V --> UI
  UI --> CORE
  UI --> ASK
  UI <--> AG
  ASK -- "exact answers, no model" --> S
  AG -- "up to two chat questions, each after approval" --> S
  AG --> L
```

**Six rules shape everything else.**
1. **Code decides, agents question.** No model output can change the verdict. The assistant can suggest a change, but only a click applies it.
2. **Each company speaks for itself.** An answer counts only if it came from that company's own host.
3. **No contact without approval.** Our page contacts no company the visitor hasn't approved, and it holds the runtime to the same rule.
4. **Missing means not known.** Silence, refusal and errors never turn into "holds", and never into "don't count on this backup" either.
5. **Drills don't depend on the assistant.** If the agents fail to load, drills still work.
6. **Models read, code counts.** A model may split a note, word a question and read a reply. Code keeps the list of needs, notices what was left out, and accepts "yes" only with the company's own words.

## 2. The sites

| Site | Needs | Role |
|---|---|---|
| Fallback | - | The product page, the core rules and three agents |
| Main supplier | Cloud X, Telecom T and Telecom U | Runs on Cloud X. Sends texts at home through T and abroad through U |
| First backup | Telecom T | Runs on its own servers, so a cloud failure looks harmless |
| Second backup | Telecom U | The alternative to compare. Also runs on its own servers. Built from the kit |
| Telecom T | Cloud X | Looks independent, but runs on Cloud X |
| Telecom U | Nothing. It runs on its own servers | The second backup's telecom. It is behind both suppliers, so its failure is the next one to check |

Every company site also has an agent that knows a few things the format has no field for (section 6.2). Cloud X is only a name that can fail. It has no site. Each company comes back 10 minutes after a failure that affects it ends.

**What the sample world produces** (accepted downtime 60 minutes)

| Failure | Main | First backup | Second backup |
|---|---|---|---|
| **Cloud X, 4 hours** (the ready-made drill) | Down | Says it works. T is down for 4 h 10 min: **Don't count on this backup** | Works, and so does U: **Backup holds** |
| Telecom T, 4 hours | Down | Down: **Backup fails too** | Works: **Backup holds** |
| Telecom U, 4 hours | Down | Works, and so does T: **Backup holds**, noting that T also needs Cloud X, which wasn't confirmed | Down: **Backup fails too** |
| Cloud X, 30 minutes | Back in 40 | **Backup not needed**, with a warning that this backup's answer doesn't add up | **Backup not needed** |
| Telecom T or U, 30 minutes | Unclear, because it needs Cloud X, which has no site to ask | Works, or is back in 40: **Backup holds**, noting that the main supplier couldn't be confirmed | The same |

**A cloud that says nothing.** Most real suppliers run on a cloud company that has no drill answers. If the second backup ran on a silent Cloud Y, its result above would become "Not known. It stays up if Cloud Y stays up". We gave both backups their own servers to keep the demo short, and we say so here because a real drill will more often look like the second result. The known-answer set has both.

Neither backup is good for everything: each fails in at least one row. That is why the product gives a verdict for one failure at a time. Every cell comes from running the facts through the rules, not from writing it by hand.

## 3. Inside the Fallback page

```mermaid
flowchart LR
  subgraph EDGE["Touches the page or the network"]
    view["view.js"]
    own["own-company.js"]
    form["reading-view.js"]
    panel["challenge-view.js"]
    card["suggestion-view.js"]
    shell["shell.js"]
    ask["ask.js"]
    assistant["assistant.js"]
    actions["site-actions.js"]
    challenge["challenge.js"]
    recording["recording.js"]
    saved["saved.js"]
  end
  subgraph FLOW["Runs the workflow"]
    drill["drill.js"]
    doubts["challenges.js"]
    facts["challenge-facts.js"]
    store["result-store.js"]
    pass["suggestions.js"]
    proposal["proposal.js"]
    words["words.js"]
    label["label.js"]
  end
  subgraph PURE["Core: no page, network, clock or model"]
    plan["plan.js"]
    judge["judge.js"]
    answer["answer.js"]
    reading["reading.js"]
    host["host.js"]
  end
  view --> drill
  view --> words
  words --> label
  doubts --> label
  view --> own
  view --> form
  own --> host
  form --> reading
  shell --> words
  shell --> doubts
  words --> reading
  panel --> doubts
  panel --> facts
  panel --> words
  assistant --> challenge
  assistant --> facts
  facts --> words
  recording --> words
  recording --> judge
  saved --> doubts
  saved --> judge
  saved --> host
  challenge --> host
  actions --> store
  actions --> pass
  actions --> proposal
  proposal --> words
  card --> words
  drill --> plan
  drill --> judge
  drill --> reading
  ask --> answer
  plan --> answer
  judge --> answer
  reading --> answer
  answer --> host
```

| Module | Job |
|---|---|
| `host.js` | Turns an address into a company ID, or rejects it. Compares names |
| `answer.js` | Decides whether a reply is a valid, usable answer to this question. Never repairs one |
| `reading.js` | Turns what the user typed into an answer, and uses it only where a company gave no usable one |
| `plan.js` | Says which companies to ask next |
| `judge.js` | Works out the verdict and its reasons |
| `drill.js` | Holds the only copy of the drill's state and is the only code that changes it |
| `challenges.js` | The same for the note, the running challenge and its doubts. A doubt closes only through it, on the visitor's click |
| `ask.js` | Asks one approved host, within 20 seconds. It loads once the page can be used, because nobody is asked before the first card |
| `own-fetch.js` | Keeps the page's own `fetch` from before the assistant loads, for `ask.js` |
| `view.js` | Draws the drill and turns clicks into commands |
| `chain.js` | Draws the company behind both suppliers as a small picture, when it goes down and the backup says that it keeps working (FR-104) |
| `own-company.js` | The box for pasting the address of a supplier, or of a company that fails |
| `reading-view.js` | The form where the user enters what they know about a silent company |
| `challenge-view.js` | Draws the challenge panel: the note, the cards, the replies and the doubts |
| `shell.js` | The frame: tabs, the side bar, and the steps and the verdict in the fixed bar |
| `words.js` | Turns a finished drill's codes into plain sentences. A code with no sentence is an error |
| `challenge-facts.js` | Picks whom to challenge, and cuts a finished drill down to short facts for our agents |
| `site-actions.js` | Gives our agents their tools. `read_result` reads those facts from `result-store.js`, and `run_drill` suggests a drill. Three belong to a running challenge, and two to a pasted list |
| `challenge-desk.js` | Where those three tools meet the running challenge. Outside one, each only answers that no challenge is running |
| `proposal.js` | Turns a suggestion into a drill the page offers, or says why it can't |
| `suggestions.js` | Passes a suggestion from the agents' tool to the page |
| `suggestion-view.js` | Draws the suggested drill above the chat, with its two buttons. It, `suggestions.js` and `proposal.js` load with the assistant, so they never delay a drill |
| `choices.js` | The failures and suppliers the page offers |
| `assistant.js` | Loads the runtime after the page is usable, sets the default model, replaces three of its prompts (section 5) |
| `challenge.js` | Runs a challenge, guards it, and pins the reply |
| `recording.js` | Plays the recorded challenge in a panel of its own |
| `saved.js` | Keeps the finished drill in the tab, and checks everything that comes back |
| `next-failures.js` | Core. Works out from the lists which single failures would hit both suppliers (section 4.8) |
| `register.js` | Core. Reads the rows of a bank's register of information and compares two contracts (section 4.10) |
| `register-view.js`, `register-sample.js` | The form for it, which loads when somebody asks for it, and a made-up register to try |
| `report.js` | Writes the report and the message for each silent company (section 4.9) |
| `report-view.js` | Draws both, with their buttons to copy and print |
| `network.js` | Picks which of a site's assistants a challenge asks, and says so when there were several |
| `runtime-parts.js` | Lists what our safety rules need from the runtime, and checks it before the assistant starts (section 10) |
| `needs.js` | Holds the needs of one challenge and the status of each. The only code that sets a status (section 5) |
| `label.js` | Works out the label from the drill's result and the needs: the worst that applies. It has no words for the page in it (section 5) |
| `terms.js` | Reads amounts, units of time, conditions and what a sentence is about. Pure functions that `needs.js` uses |
| `published.js` | Compares what an assistant said with its company's `facts.json`, and marks what isn't there (section 5) |
| `keeping.js` | Keeps the visitor's work in the tab or, if they choose, on their computer (section 4.7) |
| `guarded-turn.js` | Runs one turn of our agents under the guard, for a challenge or for a pasted list |
| `pasted-list.js` | Decides which of the reader's companies the page may show |
| `two-lists.js`, `two-lists-view.js` | Compares two pasted lists, and the form for it, which loads when somebody asks for it (section 4.11) |
| `big-providers.js` | The web addresses of about 40 companies that many suppliers share |
| `list-desk.js` | Where the reader's two tools meet the pasted list. Closed at any other time |
| `local-model.js` | Says that the live site can't reach a model on the visitor's own computer |
| `site-check.js` | The check of a supplier's own site, on the format's page. It loads nothing on the main page |
| `ask-all.js`, `findings.js`, `fixes.js` | What the check and the checker's command share: the questions, what is wrong, and how to fix it |
| `main.js` | Connects them all. It is the only file that knows every other one |

Arrows show what each module may import. `main.js` imports them all and hands each one what it needs, so `drill.js` never imports `ask.js`. The core imports nothing outside itself, so Node tests, the checker and the page all run the same files. A test fails if that changes.

**Who can do what**

| Command | A click | The assistant |
|---|---|---|
| Set up, start, change, run again | Applies at once | Shows a card, and a click applies it |
| Approve a card | Yes | **Never** |
| Cancel | Yes | No |
| Save the note about your set-up | Yes. It never affects the verdict | No |
| Set a need to "they say yes" or "they say no" | No | Proposes it. Code accepts it only with the company's own words |
| Fill in a reading from a pasted list | Applies at once | Suggests it, and the visitor ticks what applies |
| Start a challenge | Yes | No |

The assistant can never do more than the page's own controls (FR-06), and nothing said in chat can alter a result (FR-63).

## 4. The core workflow: a drill

```mermaid
sequenceDiagram
  actor V as Visitor
  participant P as Fallback page
  participant M as Main supplier
  participant K as Backup supplier
  participant T as Telecom T
  V->>P: Pick failure, length, accepted downtime
  P->>P: Check the set-up, make a drill ID
  P->>V: Card 1: both suppliers, hosts, full question
  V->>P: Approve
  par at the same time, 20 seconds each
    P->>M: answer_drill
    M-->>P: back 10 minutes after it ends
  and
    P->>K: answer_drill
    K-->>P: works, needs Telecom T
  end
  P->>P: Check both answers, plan who is next
  P->>V: Card 2: Telecom T, host, same question
  V->>P: Approve
  P->>T: answer_drill
  T-->>P: back 10 minutes after it ends
  P->>P: Judge
  P->>V: Don't count on this backup: Telecom T says it will be down for 4 h 10 min
```

### 4.1 States

```mermaid
stateDiagram-v2
  [*] --> setup
  setup --> card: start, set-up is valid
  card --> asking: at least one company approved
  card --> done: nobody approved, or only a change to apply
  asking --> card: someone is left to ask
  asking --> done: everyone replied or ran out of time
  done --> card: change or run again
  done --> done: change by click, nobody new to ask
  card --> setup: cancel, no earlier verdict
  asking --> setup: cancel, no earlier verdict
  card --> done: cancel, back to the earlier verdict
  asking --> done: cancel, back to the earlier verdict
```

**A new run never damages the old one.** A change or rerun works on a copy. The copy replaces the finished drill only when it reaches `done`. Cancelling throws the copy away and shows the earlier verdict again.

| Situation | What happens |
|---|---|
| Any state except `done` | No verdict is shown (FR-28) |
| The user edits, or the assistant calls `run_drill`, while a card waits or companies are being asked | Refused with "busy". The page offers Cancel. A card never changes under the visitor's cursor |
| A company was silent or invalid | Recorded with that reason. Not asked again in this drill. "Run it again" asks everyone afresh |
| The visitor unticked a company | Recorded as "not asked". If they then change the backup or the accepted downtime, the next card offers it again |
| A reply arrives after cancel, a change or a new drill | Every run has its own number. A result from any run but the current one is dropped, even if the drill ID matches |
| Page code throws an error | The run stops with "Something went wrong" and no verdict |

A drill has at most two rounds: the suppliers, then the companies they need. After a change or a user's own reading there can be one more.

### 4.2 Asking one company

`ask(host, question, approval)` always ends in an answer or a named reason. The whole sequence shares one 20-second limit.

1. Refuse if the host isn't in the approval.
2. Read `/agent-manifest.json` at the address `host.js` gives, which is always `https` on the live site. Don't follow redirects.
3. If it can't be read, find out why:

| What happened | Recorded as | Shown as |
|---|---|---|
| Not found, not JSON, or no bridge listed | `no format` | "This site doesn't answer drills yet" |
| The browser blocked reading, but the site responds | `no format` | The same |
| The site doesn't respond, or time ran out | `no answer` | "No answer. The site may be down, or may block other sites" |

4. Check that the bridge's address is on the same host. If not, record `no format`. Otherwise a manifest could send us to a company the visitor never approved.
5. Open the bridge in a hidden frame. The runtime waits 10 seconds for a bridge, so if it fails and time is left, try once more. This is the only automatic retry.
6. If the bridge's list has no `answer_drill`, record `no format`.
7. Call it once with the drill ID, failure and length.

A `no format` or `invalid` record also keeps the exact reason, such as "the bridge's address is on another host". Visitors see only the plain message. The checker shows the reason to the builder.
8. Close the frame, whatever happened.
9. Pass the reply to `reply.js`: at most 8 KB, valid format, right question. If not, record `invalid`.

A browser reports a blocked site and a dead site as the same error. Step 3 usually tells them apart with a second request that asks only whether the host responds, and reads nothing. A few live sites block even that and look dead.

That second request is the one place where a redirect is followed, because browsers don't allow refusing one there. It sends no cookies and doesn't say which page is asking, and the page can't read what comes back. The only thing it learns is whether something responded.

### 4.3 Who to ask

`plan.js` first returns any supplier not asked yet. Then, for the main supplier and after it the backup:

1. Skip it if its answer isn't usable.
2. Unchanged list: ask its companies if the supplier says it will be up in time.
3. List changed by the user: ask the companies on the changed list. If the supplier says it won't be up in time, ask those on its own list too, because the verdict must know whether that list explains it.
4. Take one company from each group before any group gets a second, so every group is covered.
5. Leave out the failed company, both suppliers, anyone already recorded, and any company whose name matches the failed one.

Stop at six needed companies a drill, counting changes (FR-17). If a change needs more, the page offers "Run it again", which starts a new count.

### 4.4 The verdict

`judge.js` applies section 8 of the requirements in this order.

1. **Is each answer usable?** Right format, right question, the user's plan if they gave one, reviewed in the last 365 days, and not "doesn't know" or "won't say". Plans are compared without case. An answer for plan "All" covers every plan.
2. **Which companies are confirmed, and when are they up?** Everyone starts as not confirmed. A company is confirmed at its stated time once its answer is usable and nothing it needs contradicts it. One that says it is back before something it needs is back contradicts itself, so it isn't confirmed. Repeat until nothing changes. Companies that only vouch for each other never get confirmed, and the order of answers can't matter.
3. **How does each group fare?** Take the worst case: whichever company the supplier was using, it waits for that one or switches to another, whichever is quicker. The group is met if that is within the accepted downtime. A company in the group that isn't confirmed counts as down. One whose name is borrowed, or that sits on the supplier's own host, can't be confirmed (below). One the user chose not to ask counts as down everywhere, even one step further back, so asking less can't earn a "holds" or a "not needed" (BR-14).
4. **Is each supplier fine, down or unclear?** Fine needs both its own word and its needed companies. If they disagree, or it says it is back before something it needs, it is unclear. An unclear supplier is also marked **contradicted** when, in at least one group, every company is known to be down for longer than the user accepts. "Known" means from a usable answer that nothing contradicts, or because it is the failed company.
5. **Look up the verdict** in the six-row table.
6. **If it is "not known", what does it depend on?** Run steps 2 to 5 again as if every needed company without a usable answer said it works. If that gives "holds" or "not needed", drop each of those companies in turn, in order of host, and keep only the ones that make a difference. The page shows them as the condition: "Not known. It stays up if Cloud Y stays up" (FR-29, BR-15). The verdict doesn't change. This step is skipped for a what-if.

A needed company is judged a little more gently than a supplier. If it lists a company that gave no usable answer, that gap isn't held against it, because we go only one step deep. It makes no difference whether nobody asked that company, it stayed silent, or it has no site. The result lists it as `unchecked`, and the page names it beside the verdict. When nothing else can take its place, `if_up` has it too, and the headline says "Stays up if Cloud X fails, as long as Cloud Y stays up" (BR-21). In our simulation, treating that silence as "not known" would cut the drills with a clear result from 67% to 54%, so the condition is stated instead. The two suppliers never get this allowance, even when another company needs them. With it, a backup could confirm its telecom, and the telecom could then confirm the backup.

**Which witnesses count.** The supplier writes its own list, so it could name a telecom that it controls. So `judge.js` also gets the names on the page's own list, and `witness.js` holds the rule. `plan.js` uses the same module, so a company that can't count isn't asked either.

| The needed company | What happens |
|---|---|
| Has a name like another company's in the drill, the failed one's, or one on the page's own list, at another host | It confirms nothing and contradicts nothing. The page says that two sites use the name, and shows both addresses (BR-2). Names are compared by how they look: accents, "1" for "l" and letters of another alphabet are read as the Latin letter they pass for |
| Has a name with two alphabets in one word, such as Latin letters and a Cyrillic "е" | It confirms nothing, even when no other company has the name (BR-2) |
| Is on the supplier's own host, or under it | It confirms nothing (BR-17) |
| Lists the supplier among the customers it serves (FR-77) | It counts, and the page says "both say so" |
| Anything else | It counts. The headline says "Stays up if Cloud X fails, on Quillping's word", and the line under it gives the address (BR-18). The result returns these as `one_sided` |

This stops borrowed names, not a false company with a new name. No rule in a browser can tell that company from a real one, so the page shows whose word it is. One more way round it is known: a supplier can use a second host beside its own under the same domain. It ends like a new name, so it counts, with the line under the headline.

**When the user has changed a supplier's list** (only if what-ifs, FR-31, are built), the supplier's own answer was about the old list, so step 4 uses these rows instead. Use the first that matches. The first row also applies to a supplier whose own list didn't change.

| Situation | The supplier is |
|---|---|
| It needs the other supplier, directly or through a company that answered, and the other supplier's list was changed | Unclear |
| Its answer isn't usable | Unclear |
| Something on the changed list won't be up in time | Down |
| Something on the changed list isn't confirmed | Unclear |
| It says it is down, and its own list isn't confirmed | Unclear |
| It says it is down, and nothing on its own list goes down | Down |
| It says "stops" with no time, but everything on its own list comes back | Unclear |
| Its restart time is known | Fine if the changed list's time plus the restart is in time. Otherwise unclear, even if nothing on the changed list goes down, because a long restart hints at another cause |
| Its restart time isn't known | Fine only if nothing on the changed list goes down at all, and the user didn't untick a company on its own list. Otherwise unclear |

**Restart time** is how much longer the supplier takes to recover than the companies it needs, counted from the least affected one in each group. It is known only if something on its own list goes down and the supplier and every company on that list gave a time. A supplier that says "works" has never shown its restart time.

**Why "contradicted" is a separate mark.** Silence and contradiction both leave a supplier unclear, but they aren't the same news. If one telecom of two is down, or a switch is slow, the backup may still be right, so that stays "not known". If every telecom it lists says it stops, the user should hear that.

`judge.js` returns the verdict, a reason code for each step, the companies it was based on, any company both suppliers need, and what to ask next. `words.js` turns codes into sentences, so wording can change without touching the rules. So the page's own titles differ from the names of the verdicts here ([section 8 of the requirements](requirements.md) has both).

### 4.5 Changing something and running again

| The user changes | What happens | Who is asked |
|---|---|---|
| Accepted downtime, or their plan | Same drill ID, judged again | Only companies that now matter and weren't asked |
| Their own reading of a company with no usable answer | Same drill ID, judged again, marked "on your own reading" | Companies the reading lists, after a card |
| The companies a supplier needs | Same drill ID, marked "what if" | The new company, and the old ones if section 4.3 needs them |
| The failure or its length | New drill. What-ifs are kept | Everyone |
| A supplier | Same drill ID, because the question hasn't changed. The other companies' answers are kept, and the earlier verdict stays on the page for comparison. A what-if on the replaced supplier is dropped | The new supplier, then the companies it needs |
| Nothing ("Run it again") | New drill. What-ifs are kept | Everyone |

Keeping the answers when the question hasn't changed makes the key demo moment quick: pick the second backup, approve two cards, see both verdicts side by side. The page keeps the last two verdicts, each with its own answers.

### 4.6 Starting from the assistant

This was the first Should to build (FR-04, FR-05, FR-07), and it is in the page since 26 December. The rule behind it is **suggest, then click**: the model only fills in a form, code checks it, and only the visitor can start it.

1. The user types a worry, such as "what if our cloud provider goes down for four hours?"
2. The lead passes on what the visitor said by calling `run_drill`. Code, not the model, matches it to the published list, by a company's name or by what it stands for ("our cloud provider" is Cloud X). If nothing matches, there is no card. The visitor is told which failures the page can rehearse, and how to name another company (FR-05).
3. Otherwise a card appears above the chat, and `run_drill` returns at once with the sentence the lead should say. The card shows how the worry was understood and what would change (FR-04). A length the page doesn't offer becomes the next stricter one, and the card says so, because rounding must never earn good news.
4. A click on "Run this drill" opens the Drill tab and starts it. From there it is the same drill, and each company still needs its own approval. When it ends, the page shows the verdict. The lead can explain it by calling `read_result`.

`run_drill` works only in `setup` and `done`, and never during a challenge. If the visitor changes the drill by hand, the suggestion goes away, because it was about the drill before the change.

Cards sit inside the page, not in a pop-up that blocks everything else, so the chat stays usable while a card waits. Focus moves to the card when it appears.

**Requests from other sites.** Fallback also answers other agentic sites (FR-56, the second Should, built on 26 December). Its bridge offers two read-only actions, open to every site: `list_failures` returns the failures a drill can use, and `explain_format` returns the answer format's version, the addresses of its schema and guide, and what each answer means. Neither one touches a visitor's drill. Another site's agent can use them to help a supplier write its facts, or to say which failures a firm could rehearse.

### 4.7 The user's own reading

Most real companies won't have drill answers for a long time. So for any company without a usable answer, the page offers "Enter what you know".

1. The form asks for what an answer holds (section 6.4): works, stops or back after a time, the companies it needs, and the date of the source. It also asks where the user read it: a contract, a call, or a public page.
2. The page keeps what was typed in `readings`, apart from the real answers. `reading.js` turns it into an answer in the same format, checks it with `answer.js`, and uses it only where that company gave no usable answer. A real answer always wins.
3. `judge.js` treats it like any other answer and reports which readings the verdict rests on.
4. The headline then starts with "On your own reading", and "holds" becomes "would hold". The report says the same.
5. If the reading names companies nobody has asked, the next card offers them. If another backup was tested, its verdict stays beside the new one.
6. The reading is used again when the same question is asked again. With a different failure or length, only the outcome is dropped, because it was an answer to another question. The companies it needs, the source and the date describe the company, not one failure, so they stay and are typed once (FR-70). The page remembers the lists of 20 companies.
7. A visitor who doesn't know the outcome picks "I don't know yet. I only know which companies it needs". Such a list never reaches the judge. It can only show what would be hit (section 4.8).

Each company on a reading counts as one it can't run without. The form doesn't ask which ones can stand in for each other, so it errs towards bad news.

The user can also name a failed company that isn't on the published list, by its address. Companies built from the kit then answer "unknown", which is correct, because they have nothing on file.

**What this gives.** One firm can run a drill on its real suppliers today, from facts it already holds, with nobody else taking part. Nothing it types is sent to a supplier or to us. If it opens the assistant, the model provider sees the result, and the page says so before the first message.

**Keeping it.** A reading lives in the tab. "Keep my suppliers on this computer" copies what the user knows about each company, and their last results, to the browser's `localStorage`. It is off until chosen, because it holds a list of a firm's suppliers. "Forget everything, on this computer too" removes it all. What comes back goes through the same checks as a saved drill (section 6.1), and every verdict is worked out again.

**From a pasted list.** Many suppliers publish the companies they use, as a table for privacy law. A browser can't read those pages from another site, so the user pastes the text.
1. The page keeps the text, up to 32,000 bytes, and says that it goes to the AI model.
2. A third agent of ours, the **reader**, gets it from the page's own action. A list over 8,000 bytes is cut between lines and read in up to four parts, one turn each. Three of six real lists we tried needed that. It returns each company, what it is for and a likely web address, through a second action. Long table cells are cut first, because they hold legal text and cost allowance.
3. Code drops any company whose name isn't in the pasted text, word for word. For the big shared providers, code also sets the address, and joins their branches into one line. Two lists seldom write "AWS" the same way, and the same company must get the same address on both.
4. The form shows what is left. Nothing is ticked, because "uses" isn't "can't run without". The user ticks those, and checks the address.
5. A click applies it, as an ordinary reading. No company is contacted.

The pasted text is untrusted, like anything a supplier sends. The reader has only those two actions, and no partner can be reached while it works. So the worst a hostile text can do is suggest a company that its own text names.

**What it doesn't give.** A reading is only as good as its source. Public lists often name the companies a supplier uses, but not what happens when one fails.

### 4.8 Which failures to check next

The product's question is which failures would take down both suppliers. A drill answers it for one failure, so after each drill `next-failures.js` lists the others worth running. It is a pure function in the core. It contacts nobody and uses no model. It works on typed lists too, and then this drill's own failure is in the list as well, because nobody has said what it does.

1. Take every company that either supplier's list names, from its answer or from the user's reading.
2. A failure hits a supplier if, in at least one group, every company is the failed one, or is known from its own list to be hit by it in the same way. So a cloud that hits a telecom, which then hits the backup, is found, one step deep as everywhere else.
3. Put those that hit both suppliers first, then those that hit only the backup, then only the main one. Leave out the failure just run, unless a list is all we have. Show six at most.
4. Each has one button, which sets up that drill. Its card still asks before anyone is contacted.

After the ready-made flow with the second backup, the first line names Umberfell Telecom and says: "Both suppliers say they need it."

**It never gives good news** (BR-19). A company that isn't on a supplier's list may still matter to it, so the page says only what would be hit, and whose word that is.

### 4.9 When no supplier has joined

This is every real firm today.

```mermaid
flowchart LR
  a["Two suppliers that don't answer"] --> b["Say so, and what can still be done"]
  b --> c["Type or paste each one's list, once"]
  c --> d["Failures that hit both (4.8)"]
  d --> e["Run one as a drill, on your own reading"]
  d --> f["A message for each supplier, ready to send"]
  f --> g["A supplier that answers replaces the reading"]
```

- **What the firm didn't type in:** which companies are behind both suppliers, which failure to look at first, and the exact question for each supplier.
- **The message** names the failures and lengths, asks for one of the format's five answers and for the companies behind the service, and links to the guide and the kit. It doesn't name the firm's other supplier. The user sends it, not the page.
- **What the agents do here:** they read pasted lists. They can't question a company that hasn't joined, and the page says that where the challenge would be (FR-74). An agent that speaks for a real company is out of scope.
- **The report** (FR-34) is the record: settings, date and time, who was asked and who wasn't, whose word each line is, and what is the user's own reading.

### 4.10 Two contracts in a bank's register

A bank in the EU must already keep a list of the companies behind its critical suppliers. [Implementing Regulation (EU) 2024/2956](https://eur-lex.europa.eu/eli/reg_impl/2024/2956/oj/eng) sets the layout. So such a bank gets something today, before any supplier has joined.

1. The user pastes rows of template B_05.02, which says who is behind each contract, and of B_05.01, which has the names and the ultimate owners. `register.js` reads both. It takes cells copied from a spreadsheet and CSV files, with the official column codes or with every column in the official order.
2. The user picks two contracts. The page names each company that is in both, at any depth, and each owner that has a different company in each. The second is what the regulation calls closely connected providers, and no list of names would show it.
3. A row that isn't clear is named with its line. A company whose place isn't clear still counts, because leaving it out could hide the one that both share.

**It is no drill.** The register uses LEIs and other codes, and a drill asks web addresses, so nothing here reaches the judge. It can only give bad news (BR-19), and it is no proof that a bank meets a rule.

**A register is confidential.** No model reads it, nothing is requested while it is open, and nothing is kept: T9.63 checks all three.

### 4.11 Two public lists, side by side

A drill on two suppliers that haven't joined took 27 to 31 actions, mostly typing addresses and ticking companies. This form takes five: open it, paste two lists, compare, and copy the message (FR-106).

1. The reader agent (section 4.7) reads each list. Code drops every name that isn't in its text, as for a single list.
2. `two-lists.js` matches the companies by address, or by name when there is none. It shows the ones on both lists, with what each supplier uses them for.
3. The message asks a supplier what happens to it if they fail. It doesn't say that the visitor has another supplier.

**It is no drill, and has no verdict.** A list shows who a supplier uses, not what would stop. So it only names whom to ask about, and a company on neither list may still be behind both. Nothing is kept after the form closes.

## 5. The core workflow: a challenge

```mermaid
sequenceDiagram
  actor V as Visitor
  participant P as Fallback page
  participant L as Lead
  participant C as Challenger
  participant K as Second backup's agent
  participant U as Telecom U's agent
  V->>P: Challenge this verdict
  P->>P: Set aside the allowance, pick the supplier, start the guard
  P->>L: Challenge message, with no chat history
  L->>C: Hand over
  C->>P: read_result
  P-->>C: Verdict, reasons, the note: 25,000 codes an hour, mostly on Saturday night
  C->>P: split_note: "25,000 codes an hour", "mostly on Saturday night"
  P->>P: Is every number, day and time covered?
  P-->>C: One question that holds both needs
  C->>P: Wants to ask the backup
  P->>V: Card 1: host, the full question, the needs in it, who pays
  V->>P: Approve
  P->>K: Can you do each of these for a new standby customer?
  K-->>C: 10,000 now, more if our telecom has room. Any hour, if its desk is open
  C->>P: follow_up: Telecom U, for both needs
  P->>P: Is it on the backup's list, and did it answer? Then link it
  C->>P: Wants to ask the telecom
  P->>V: Card 2: host, the full question, who pays
  V->>P: Approve
  P->>U: Can a customer add 15,000 texts an hour at once, and change a route on a Saturday night?
  U-->>C: 20,000 at once. The desk is closed at weekends
  C->>P: report_findings: a status and a quotation for each need
  P->>P: Are those words in the reply?
  P->>V: Stays up if Cloud X fails. Will it work for you? No, with every cause
  P->>P: Turn has ended: lift the guard, empty the links
```

**Why two questions.** The first reply sounds like a yes to both needs. Only the telecom can say whether its desk is open on a Saturday night, and it doesn't know what this user needs. The second question can't be written until the first reply arrives. It is the same idea as the drill: the company behind the supplier can overturn what the supplier says. Whether several agents do this better than one model with both companies' facts is measured, not assumed (QR-07).

**Setting it up**
1. **Which companies.** Page code picks the supplier the verdict turns on: the main supplier when the backup isn't needed, otherwise the backup. The user can switch. The second company is chosen **after** the supplier's reply, from the companies on its list that answered in this drill. A company that didn't reply, or lists no agent, can't be asked (C-03). If the reply depends on one of those, the page names it as the one to ask.
2. **The links.** The challenger has two slots for partners. The page fills them with `https://<host>/<network name>`, using the network that each company's manifest marks for drills with the tag `fallback-answer/1`, or else its first. The drill saves which. If the site has several, the card says so: "This site has 2 assistants. We ask "telecom_u_assistant", the one it marks for drills." The linking guide says never to use a slot for a partner, because an empty one makes the chat ask the visitor for an address. That rule fits a site that knows its partners. Ours is chosen by the visitor, so we use slots, refuse that prompt, and accept the build's warnings about slots and open policy. The runtime reads a slot when the partner is called (C-15), so the page fills the second one only when `follow_up` names a company. The runtime keeps these addresses in memory and in the browser's storage, so the page sets both. The page empties both slots when the page loads, when a drill starts and after every challenge. Clearing only the stored one sent the challenger to the previous supplier in our test.
3. **What the challenger sees.** The result as short facts, plus the note about the user's set-up. Text a supplier wrote is cut to 80 characters a field, and its free-text note is left out.
4. **The set-up note.** One field on the page: "Anything about how you use them?", such as "we send about 60,000 codes an hour" or "our busiest time is Saturday night". The user's plan has its own field, because code can compare it. Only the visitor fills it in, because a model retelling it could change a number.
5. **The needs.** The challenger calls `split_note` with the parts of the note, each in the user's own words. Code checks that each part is really in the note, and that every number, weekday and time of day in the note is in a part. Any of these left over becomes a need of its own, so nothing is lost if the model misses it. So does a part that says what must be so, such as "support has to as well", with the clause it points back to (FR-97). In the first sealed trial, the model left such a part out in 3 of 60 runs. What is still left out is shown, because asking about it could tell a company who the visitor is. An amount and a day in one part are two needs, because a "yes" to the amount says nothing about the day. The page shows the list before anyone is asked. With no note, there is one need: what most often stops a new standby customer.
6. **The first question.** `split_note` returns the question, written by code from the needs, and the challenger passes it on. `run_drill` works the same way, because the free model dropped a company when it worded a list itself. The card shows what is really being sent. A need is marked "not asked" when one of its days, amounts or main words isn't in it. A small word that the model changed while copying doesn't matter. When a need has a day or time, code adds "At which hours can you switch a new customer on?", because a day alone got "I don't know" from a company whose facts say when it can. When a need has an amount and a company is behind the supplier, code also asks "Is that amount already set aside for you at the company you rely on?" (FR-98), if there is room for it. When a need says how soon the customer must be switched on, code adds "What is the longest wait for a new customer?" (FR-101). Asked only "within an hour?", Qwen's version of the backup left its two-hour wait out in 4 of 4 replies, and Gemma's in 2 of 3 when the note had an amount too. Unless the user turns it off, code adds one more need at the end: "switch us on while Cloud X is down" (FR-76). It ties the agents to the product's main question. A "yes" to it must name the failed company, so a general "we can always switch you on" doesn't count. If the model overlooks a sentence that names it, code shows that sentence, as "it depends". If the words give hours or a condition, it becomes "it depends". It is never passed on to a second company, because only the supplier knows.
7. **The second question.** The challenger calls `follow_up` only when the reply depends on a company behind. It names the company and the needs that depend on it. Code refuses the call unless a sentence of the reply leaves something to another company, such as "approved by our telecom" (`handsOver` in `terms.js`). Without that check, both models we tried asked a second company that had nothing to add, and its "I don't know" replaced a clear answer. Code adds any need that the model missed, when the reply has a condition that names that company's job, such as "if our telecom's desk is open". If the challenger reports a condition without asking about it at all, the page sends it back once. `follow_up` returns what is still missing for each need. Code does that subtraction: 25,000 needed, less the 10,000 the backup has, is 15,000. Left to do it alone, the free model asked for the whole amount and got a "no" to something that was possible. The challenger then words the question itself, because what to ask comes from the reply. The runtime allows one call to each partner in a turn, so it can't go back and forth. The question must not name the supplier, because we don't tell a needed company who relies on it (QR-33). The page checks the text for the supplier's name and host, and refuses it if either is there.
8. **The findings.** The challenger calls `report_findings` with a status and a quotation for each need. `needs.js` applies these rules, and the model can't get round them:

| Rule | Otherwise |
|---|---|
| "They say yes" and "they say no" need a quotation that is in that company's pinned reply | "Not settled". The page says that the company replied, that our agents didn't quote it correctly, and to read the reply |
| Code widens the quotation to the whole sentence. A sentence with a condition, such as "if", "once" or "pending", a doubt, such as "usually", or a "no" in it can't be a "yes". One exception: "never the promotional route" is a yes to "no promotional route" | "Not settled" |
| The sentence must be about the need. A day or time needs opening hours, or every day and time that the need names. "Day and night" doesn't prove a Saturday night. Anything else needs a key word in common, or two words from one row of the short list `SAME` in `terms.js`, such as "sms" and "text". A unit of time and the companies' own names don't count | "Not settled" |
| Code compares what it can. Every amount in the sentence must reach the amount needed, and all must be for the same unit of time. An amount that can be read in two ways, such as "25.000", proves nothing. Opening hours must cover the day and time | "Not settled". With two units, the page shows the sum: "25 a second would be 90,000 an hour, if it lasted that long" |
| **Two companies' amounts are added only when the supplier says that its own is already set aside at the company behind it** (`setAsideFor` in `proof.js`, FR-98). Otherwise 10,000 from the supplier and 20,000 from its telecom may be the same capacity. Code must know every word of that sentence too, so "shared with three other firms" stops it | "Not settled", with both amounts, the reason, and the supplier named as the one to ask |
| Code reads opening hours itself, when a reply gives one clear set. If they rule the time out, it is a "no", even if the model wasn't sure. If they cover it, they can prove a "yes" that the model gave, but never make one | What the model said, by the rules above |
| Code compares how soon something is needed with how long the reply says it takes. A need "within an hour" and the words "a new one waits about two hours" make a "no", even if another sentence depends on a company behind. "Within two hours" may be sooner, so it proves neither. "If an outage hits many firms" is read like "when", because every drill is about an outage. An outage of the supplier itself is still a condition | What the model said, by the rules above |
| **A "yes" must be proved** (`proof.js`, FR-96). The sentence names the reader or a new customer, says that it is so now, and gives a value that is enough. No other amount, wait or opening hours in the reply is too little. Code knows every word of the sentence, so "existing customers", "from next summer" and "as an extra" all stop it, though none of them is on any list. Every other sentence of the reply is a greeting or would be a "yes" on its own. A need with nothing to measure never gets a "yes" | "Read it yourself", with the sentence. If another sentence takes it back, "Not settled" |
| A model's "no" doesn't stand when the sentence it quotes offers enough | "Read it yourself" if the sentence passes the test for a "yes". If not, "Not settled" |
| A sentence that decides another need doesn't spoil this one, unless it points back, as in "but not for those". It counts only when our agents didn't call that other need a "yes", so a company can't clear the way for a "yes" with it | As if the sentence weren't there |
| A need that our agents left out of their report, though they reported others | "No" if the reply gives a wait that is too long. If a sentence is about it, "Not settled" with that sentence. Never a "yes" |
| A need that `follow_up` passed on can be settled only by the second company's words | "Not settled", with that company named. If it is silent or doesn't know, with the supplier's own sentence |
| A sentence that names what must happen first, such as "if our telecom has room", five days' notice or certain hours, is shown as a condition (`isCondition` in `label.js`). It must be about the need, and not say "usually", "I don't know" or an amount that is too small even then | "Not settled" |
| A need that was in no question | "Not asked" |
| A company that was asked and didn't reply | "No reply" |
| A reply that came, but no finding, because the challenge was cut short | "Not worked out", beside the reply |

**What isn't published** (FR-101). When a challenge ends, the page reads the `facts.json` of each company whose words it shows, and `published.js` compares the two. A sentence is marked when it has an amount, a length of time, a day or an hour that is neither in those facts nor in our question, and no published fact shares two thirds of its words. `words.js` then adds "Not in its published answers. Its assistant told us." to the finding. This is a claim about a company, so every doubt means no mark: a site without the kit's `facts.json`, a file that takes over 3 seconds, or a sentence with nothing to measure, such as one about languages. It doesn't say that the fact is secret. Anyone can download the assistant's instructions (section 6.2).

**What is published, and the assistant didn't know** (FR-108). Three of the misses in the first sealed trial were of this kind: the company's facts had its opening hours, or how long a sender name takes, and its assistant said "I don't know". So once the visitor lets us ask a company, the page also reads its `facts.json`, and `needs.js` looks there when our agents report "nobody knows". Only what code can compare counts: a wait, opening hours or an amount. It ends as "no" or "Read it yourself", never as "yes", because nobody has promised it to this customer. A published "no" also stands against a quotation that the company never said. A file that is slow or broken changes nothing, and a stopped challenge doesn't wait for it.

A trial on 27 December played the worst model we could think of: it says "yes" to every need and quotes every sentence there is. On 1,600 needs from fresh practice cases, the first version of these rules let a wrong "yes" through on 911, mostly with true sentences about something else. The last two checks were added for that. Now it is 86. Those we looked at share a word with the need and take understanding to tell apart, such as "registering a sender name takes about a week". No need was lost, and every right "yes" and "no" still got through.

On 28 December the last of these rules turned the question round. The others look for signs that a "yes" is wrong, and companies have endless words for that. This one lets a "yes" through only when nothing in the sentence is unknown to code. On 240 replies that another model wrote, and that nobody had read before the rule was fixed, it let none of the 120 false ones through. The rules before it let 108 through. The price is high for sales talk: of 74 true replies that used to be a "yes", 66 now say "read it yourself", because they hold words that code doesn't know. Our kit tells a company's agent to answer plainly. On 29 December a second test turned the same way: a "yes" survived a next sentence such as "we stopped taking new customers", so every other sentence now has to be harmless too. That costs most of what was left. Replayed through the rules, the saved runs of our agents on the practice and first sealed sets have 1 "yes" where they had 12, and of the 74 true replies above 1 stays. A sentence can still be false, or mean something else in its reply, so the page shows it beside the status. In the trials, "read it yourself" counts as a "yes", so the rule can't improve our scores. The words are English only, so a reply in another language is never more than "read it yourself".

On 1 January the same saved runs gave 8 "yes", up from 1, and later that day 14. None of them is false. The rule isn't looser about unknown words. It no longer trips over a sentence that answers another need, a plain "I don't know" about another need, a repeat such as "this includes Friday morning", or "from day one". It also learned a dozen plain words, such as "store" and "operates". "Read it yourself" is still the most common good answer, because many needs have nothing to measure.

**Outside a challenge.** The lead can hand over to the challenger in ordinary chat, because the runtime has no way to switch a partner off. The slots are then empty and the address prompt is refused, so nothing can be contacted. The runtime would also write each link into the browser's storage. We switch that off, because a tab closed during a challenge would leave the visitor's suppliers behind. `read_result` also gives the challenger its next step: ask the supplier, or answer "Press Challenge this verdict". The page writes that step, because it knows whether a challenge is running. When we sent true or false and left the rest to the model, the free one followed the wrong rule in 3 of 5 live runs. A test covers this.

**Keeping it safe.** The runtime trusts a partner's network more than we can. Left alone, a hostile supplier's network can fetch any address with no card, open a pop-up that never closes, or ask the visitor to type an address. So the page takes control without editing the runtime's files:

| The page replaces | With |
|---|---|
| The runtime's consent prompt | Our own card with the whole question: "ask" or "don't ask", and no "always". Each company gets its own card. A request for any other host is refused with no card |
| Its "enter an address" prompt | A refusal |
| Its pop-up window prompt | A refusal, so a broken bridge ends the challenge instead of hanging it |
| `fetch`, during a challenge only | A guard that allows our own site, the companies approved so far and the chosen model provider, and refuses redirects from any site but ours. It allows 16 model calls at most, each of 64 KB at most. A company writes its assistant's instructions, and with the visitor's own key the visitor pays for them. A longer call isn't sent, and that company counts as not replying. Once the findings are in, the page answers our agents' last two calls itself, with "Done.", because nobody sees those words and they had the longest history to pay for. After 90 seconds, not counting the cards, it refuses everything |

**Showing the result**
9. **The pinned replies.** The page copies each from the runtime's record of the call to that company, not from the challenger's retelling. It takes only the final answer of that company's front agent, never text from its helpers. A model that misquotes a company can't change it. Each is marked "Said in chat. It can only lower the answer". It also says "Written by an AI model, not by a person there. It can know more than Quillping's published facts", with a link to those facts, so a visitor can see what asking added. For a supplier we don't run, the link goes to its site, because we can't know where it keeps its facts. Under each question stand the address and the time it was asked. Below the replies, "What it comes to" says what is ruled out, what is open and what to get in writing. Code writes those lines from the statuses, and the chat remembers the same words. Our agents' own closing words are never shown: nobody checks them, and one once called a need met that the list said wasn't.
10. **The label.** Under the headline stands a second line, "Will this backup work for you?", with one label. `label.js` works it out from the drill's result and the status of each need, and `words.js` writes the causes. **The headline is the drill's alone. The label can only get worse with what our agents find** (FR-99).

| Label | When |
|---|---|
| **No** | It goes down too, comes back too late or is contradicted. It refuses a need, or the user ruled it out |
| **Unknown** | No refusal, but an answer is missing, unclear or can't be used, or a challenge didn't get to it |
| **Conditionally** | Nothing refused or missing, but the company named a condition, the user has to read its words, a company further back is silent, or the result rests on what the user entered |
| **Yes** | It stays up, and says yes to every need. The page adds "By Quillping's own word. Nothing was tested" |

    The worst one wins, and all causes are listed, the worst first. With no challenge yet, a backup that stays up has no label: "Your needs aren't checked yet". "Conditionally" and "Yes" say something good about the user's needs, so they wait until the user has named one. A main supplier that was challenged says nothing about the backup, so its needs are listed without a label. If two challenges ask about one need, the worse answer stays. Otherwise asking again until a model says "yes" would raise the label. A second try can only replace a need that the first one didn't get to.

    Without a note there are no needs to count, so an open reply is shown as "Your needs aren't checked yet. 1 open doubt". Only the user can close a doubt, as "settled" or "rules it out for us", so a persuasive supplier can't close its own. A settled one no longer counts, and the page says so instead of "Yes". The tick becomes another mark while anything is open.
11. **Which verdict it belongs to.** Every verdict has a number, and a reply is pinned to that number. After a change, it is marked "about an earlier verdict". The page keeps the newest six challenges.

**One thing at a time.** The button is off while the assistant is working. During a challenge the chat panel is inactive.

**Stopping early.** The runtime can't cancel a turn. When the user changes the drill or time runs out, the page moves on at once and drops anything the challenge still says. The guard stays on and refuses every request until the runtime's turn has really ended. Only then does the page lift the guard, put the chat history back with those closing words added, and turn the chat and the button on again. Lifting it sooner let an abandoned turn keep calling the model in our test. The list of needs lives in the page, not in the model's answer, so a challenge that is cut short still shows where each need got to (FR-69).

**When it doesn't go to plan**

| What happens | What the visitor sees |
|---|---|
| The visitor declines a card | "Not asked." The question joins what to ask next. After a declined second card, the challenger sums up the first reply alone |
| The challenger never asks anything | "Our agents asked nobody.", and the page's usual list of what to ask |
| The provider refuses the visitor's own key, or it is out of credit or over its limit | Which of these it is, and a link to check or delete the key |
| No reply in time, or the supplier's site fails | "No reply." The question joins what to ask next |
| No supplier can be challenged | The button is off, with the reason |
| This visitor's limit for the day is used up | "You've used today's free AI challenges.", the time at which the count starts again on their own clock, how to use a key, what to ask next (FR-65), and "Play a recorded challenge" (FR-66) |
| No free provider has room | "The free AI is used up for everyone right now.", with no time, and the same ways on |
| The provider fails or runs out in the middle of a challenge | "Our free AI stopped, so our agents are starting again with a backup one. You approve each question again." If none is left, the challenge stops with the reason, and replies already pinned stay. The proxy's message is never shown as a company's words |

**The recording.** `recordings/challenge.json` holds one real challenge run on the live sites: the drill, the set-up note, every agent's words, the model, the date, and a checksum of the `facts.json` of both companies asked. The page plays it as text, step by step, under the label "Recorded, not live". It belongs to the ready-made drill with the second backup. It plays in its own panel, which starts with that drill and its verdict, so it can be opened from any result and can't be mistaken for a comment on the one on screen. `npm run record` makes it: a script visits the live page as anyone would, approves both cards, and saves what the page has kept. It refuses a run that was stopped or where a company didn't reply, and it checks that the live facts are the ones in this repo. A person then reads it. Nobody edits it, and the build fails if the checksum no longer matches. It must be made again after step C, because it shows the earlier challenge. A visitor who then wants a live one presses Challenge on their own verdict. No key is needed.

**Who provides the model** (FR-67). By default we do, for free. The challenge's hosting guide describes how: a small proxy stands in front of the model, and the manifest marks it as paid by the publisher. Ours is a Cloudflare Worker, live since 25 December. It stands in front of Workers AI on the free plan and, since 30 December, two other companies.

- **Who can use it.** Our six sites only. An origin check stops other websites, not a script, so the daily limits are the real protection.
- **Four ways to get an answer, in this order** (FR-100, `proxy/providers.js`): Gemma at Cloudflare, the same Gemma at Vaaya, Qwen at Groq, and GLM at Cloudflare. GLM comes last because it did worst in our trials. It draws on the same units as Gemma, so it is skipped when those are gone.
- **One provider for each challenge.** The ticket below is tied to it. When it fails, the page gives the ticket back, asks for one from another provider, and starts from the first question. It is the page that starts again, because the approvals are the visitor's. For ordinary chat the proxy does this alone: only the first call of a message can move. The later calls of a message begin with the same text, so the proxy knows them by a scrambled mark of it, and asks the same provider.
- **Only where there is room.** At Vaaya three challenges or messages may start in a minute, and at Groq one. Each also has its limit for a day. We stop a little before the provider would. A short wait that a provider asks for is waited out, up to 30 seconds.
- **After a failure** a provider is left alone for a minute, and for 15 minutes when its allowance is gone.
- **Limits.** One visitor gets 1,500 units a day at all providers together, or about 12 challenges. That is 15% of Cloudflare's 10,000. Vaaya and Groq count tokens, so we count theirs at Gemma's price. Request size and output length are capped too. Ordinary chat uses the same allowance. One home or phone gets a whole block of IPv6 addresses (a /64), which counts as one visitor. A larger block (a /48) holds 65,536 of those, so all of it together gets what three visitors get.
- **Only text, from the four roles of a chat.** A picture or any other kind of content is refused, because our count by size would put it too low.
- **A ticket for each challenge.** `POST /v1/challenge` sets 240 units aside at once and returns a random ticket. If the visitor has less left, there is no ticket, no challenge starts and no company is asked. The page's guard adds the ticket to each model call, and only to our own proxy. Calls with a ticket draw on it, whatever address they come from, because a browser can use IPv4 for one request and IPv6 for the next. It ends after 16 calls or 10 minutes, or when the page gives it back, and what is left returns to the visitor.
- **A limit by cost.** The counter first holds the most a call could cost, at the published prices, counting each byte of the request as a token. It then corrects that with the usage the model reports. A call that reports nothing keeps the full charge. The largest call allowed, a 16 KB request with 500 tokens of output, holds 163 units. With 800 tokens, the cap until 27 December, it held 171 and was measured at 166.5. A challenge that asks two companies uses 100 to 145 units in about 11 calls. The rest of the 240 is there because the last calls are the longest, and each must be held in full before it starts.
- **When it runs out,** it answers with a normal chat reply that says whose limit it is, as the organisers advise. In a challenge that reply could be mistaken for a company's words, so it also carries a header. The page's `fetch` guard sees the header and stops the challenge.
- **If the model fails** before it has sent anything back, the proxy asks it once more. Then it counts as failed. A model that hasn't begun within 25 seconds is told to stop, so that it doesn't use units for a reply nobody reads. The page shows which model answered, and the README says which company runs it (QR-58).
- **Cost.** With no paid plan behind any of the three, it can't run up a bill.
- **A visitor's own key** never goes to it. The runtime sends that to the visitor's own provider.
- **If it is down,** drills still work, because they don't use it. The visitor can use their own key or play the recording.

## 6. Data

### 6.1 A drill

```js
{
  id: "d-7f3a",
  run: 5,                          // goes up with every start, change and rerun
  number: 3,                       // goes up with every new verdict
  question: { drill: "d-7f3a", failure: "cloud-x.example", failure_name: "Cloud X",
              lasts_minutes: 240, accept_minutes: 60, today: "2026-12-23" },
  main: "main.example", backup: "backup.example",
  names: { "main.example": "Main supplier", "telecom-t.example": "Telecom T" },
  networks: { "backup.example": "backup_assistant" },
  answers: { "main.example": { /* its answer */ }, "backup.example": { missing: "no answer" } },
  asked: { "main.example": "2026-12-23T09:12:00.000Z" },   // when each one was asked
  readings: { "telecom-t.example": { /* what the user typed, with its source and date */ } },
  result: { /* what judge.js returns, section 5 of the specification */ }
}
```

The page keeps the last two of these, to compare two backups. Beside them it keeps the lists that the user entered (`known`), the note and the challenges. Each challenge has the drill's `number`, the supplier it was about, every question and reply, and a status with the company's own words for each need.

- The working copy lives in memory. After every change, and when the page is left, it saves the last finished drill, the one before it, the note, the readings and the doubts in the tab's `sessionStorage`, and takes them back when it loads again. This is needed for visitors who use their own Otari account: signing in to it is a full-page redirect in the runtime, which would otherwise wipe the drill the visitor is about to challenge. Saving a key also loads the page again. Tested with a stand-in for Otari's sign-in, not with a real account.
- Only a finished drill is saved. If a card was waiting or companies were being asked, the visitor gets the last finished one. "Clear everything and start over" clears it, and so does closing the tab. With the visitor's own AI key in the browser, the button says "Clear everything, your AI key too" and deletes that as well. The page then loads again, because the runtime also holds the key in memory. No other site can read it. What comes back is checked like any other input: verdicts aren't saved but worked out again, and every company's answer goes through the format's check again.
- Suppliers receive only the drill ID, failure and length.
- Names come from our own list for the sample sites and from the supplier's list for needed companies. For a pasted site, the card shows only the host, because we know nothing else before asking.

### 6.2 A supplier's facts

This is the second backup's file.

```json
{
  "service": "Login codes by text",
  "plan": "Enterprise",
  "hosting": "own",
  "basis": { "type": "statement" },
  "reviewed_on": "2026-11-01",
  "needs": [
    { "for": "text delivery", "any_of": [{ "host": "{{telecom-u}}", "name": "Telecom U" }] }
  ],
  "answers": {
    "{{cloud-x}}": { "answer": "works" },
    "{{telecom-t}}": { "answer": "works" },
    "{{telecom-u}}": { "answer": "recovers", "restart_minutes": 10 }
  },
  "agent_facts": [
    "New standby customers can send up to 10,000 codes an hour. We can add more within the hour, if our telecom has room.",
    "We can switch your traffic on at any hour, if our telecom's desk is open to change the route.",
    "We can send under your own sender name the same day, if our telecom has it registered."
  ]
}
```

- A failure that isn't listed gives `unknown`.
- `recovers` takes either `back_after_minutes`, counted from the start, or `restart_minutes`, counted from the end of the failure. The kit adds the failure's length to the second, so a short failure and a long one get different answers. The published answer always has `back_after_minutes`.
- `needs` is required for a supplier. A company that is only ever needed by others, such as Telecom U, may leave it out.
- `{{names}}` are for our sample sites only. The build replaces them with real hosts, which differ between a laptop and the live sites. It fails if any are left.
- Telecom U's file has three to match. Each one turns the backup's "yes, if" into a clear answer:

| The backup says "yes, if our telecom..." | Telecom U's fact | What it means for the user |
|---|---|---|
| has room for more | "Any business customer can add 20,000 texts an hour at once, on top of what it sends now. A login code is one text. More than that needs five working days' notice." | At most 30,000 codes an hour that day |
| has its desk open | "Our desk changes routes from 08:00 to 20:00, Monday to Friday. It is closed at night and at weekends." | A failure on Saturday night waits until Monday |
| has the sender name registered | "Registering a new sender name takes about a week." | Codes would arrive from an unknown name, unless it is registered now |

- The first is worded as a term of sale, not as spare capacity, because the kit's guide tells companies not to publish that (QR-36). The first backup and Telecom T have facts of their own. A note on any other topic gets "I don't know", which joins what to ask next.
- `agent_facts` are things the format has no field for. Each one is a common reason why a working backup still doesn't help, and each is all this supplier's agent knows beyond its answers.
- For FR-98 the second backup has a fact at the end of its list: "The 10,000 codes an hour that we offer are already set aside for us at our telecom." Without it, 10,000 and 20,000 couldn't be added to 30,000.
- For FR-76 the second backup has one more fact: "New customers are switched on in our console. Its sign-in runs on Cloud X, so while Cloud X is down we do it by phone, on working days from 09:00 to 18:00." The backup stays up without Cloud X, so its `needs` list is true. The format has no field for what it takes to switch over, and only a question finds it.
- `agent_facts` go into the instructions of the supplier's agent, so each fact is written in one place.
- `on_request` holds facts that only the agent gives (FR-80). The build leaves them out of the page and of the published `facts.json`, and the page says "Not all our terms are on this page." The second backup has one: "When an outage hits many firms at once, we switch customers on in turn, so a new one waits about two hours." A company has a reason not to advertise that, and none to hide it from a customer who asks. It matters most in the very failure a drill is about.
- **It isn't a secret.** The agent of a static site runs in the visitor's browser, so its instructions are a file that anyone can download. A program that looks there would find the fact without asking. A company that needs real secrecy has to answer from its own server, which this kit doesn't do.
- The runtime accepts only a small part of JSON Schema for actions, so `answer_drill` declares its input and no output schema. The full schema is checked by `answer.js` and the checker.

### 6.3 Company IDs

A company ID is a lower-case host name. The page rejects IP addresses, single words such as `router`, and private endings such as `.local`. This blocks private addresses written directly. A page can't detect a public name that points to a private address, so approval and `https` are the remaining protection. Names with unusual letters are shown in their encoded form, so look-alikes stand out.

For local development, `host.js` also accepts a short list of `.localhost` hosts with their port. The list is in `core/local-hosts.js`. It is empty in the repository, and only a local build fills it in.

The site must be at the root of its host. A site in a subfolder, such as `name.github.io/project`, can't join in this version, although the challenge allows such sites. The page says so before it contacts anyone, and offers the root (FR-18). Supporting folders would change what a company ID is in every part of the core, so it waits.

**Names are only labels.** The page says "Both suppliers need Telecom T" only when the hosts match. Two names are alike when they match after removing case, punctuation, word order and endings such as Ltd or Inc. If a needed company's name is like the failed company's but its host differs, its answer can't confirm anything (BR-2). The same holds for every other name in the drill and on the page's own list (section 4.4).

One company answering from two hosts with unlike names is treated as two. The page says that companies are matched by web address.

### 6.4 An answer

This is what a supplier's `answer_drill` returns: one JSON object.

| Field | When | Meaning |
|---|---|---|
| `format` | always | `fallback-answer/1` |
| `question` | always | The drill's ID, the failure and its length, repeated back |
| `answer` | always | `works`, `stops`, `recovers`, `unknown` or `declined` |
| `note` | optional | Up to 200 characters. Shown to people, never used in the verdict |
| `applies_to` | works, stops, recovers | The service and plan the answer covers |
| `basis` | works, stops, recovers | A statement, or a test with its date |
| `reviewed_on` | works, stops, recovers | The date a person last checked the answer |
| `back_after_minutes` | recovers | Counted from the start of the failure |
| `hosting` | works, stops, recovers | `own` for its own servers, or `listed` when the company it runs on is in `needs`. If a supplier leaves it out, the answer still counts, with a warning (BR-16) |
| `needs` | works, stops, recovers | Outside companies the service can't run without. Required for a supplier, optional for a company only needed by others |
| `needs_left_out` | optional | `true` when the supplier needs companies that `needs` doesn't name. Its list can then only give bad news (BR-20) |
| `serves` | optional | Hosts of customers that agreed to be named, 50 at most. Only used to say "both say so" (FR-77). Never changes a verdict |

`needs` is a list of one to six groups. Each group says what it is for, which one to six companies can provide it (`any_of`), and how long switching between them takes (`switch_minutes`, required when there is more than one).

```json
{
  "format": "fallback-answer/1",
  "question": { "drill": "d7", "failure": "cloud-x.example", "lasts_minutes": 240 },
  "answer": "works",
  "applies_to": { "service": "Login codes by text", "plan": "Enterprise" },
  "basis": { "type": "test", "tested_on": "2026-10-12" },
  "reviewed_on": "2026-11-01",
  "hosting": "own",
  "needs": [
    {
      "for": "text delivery",
      "any_of": [
        { "host": "telecom-t.example", "name": "Telecom T" },
        { "host": "telecom-u.example", "name": "Telecom U" }
      ],
      "switch_minutes": 10
    }
  ]
}
```

- If only part of the service works, the answer is `stops`.
- If the supplier has nothing on file for a failure, the answer is `unknown`, never `works`.
- `needs` is written once for the service, not once per failure.
- The companies in a group are in no particular order, and the format says so.
- A supplier that lists itself in `needs` has given an invalid answer.
- The answer carries no supplier ID and no contact address. Fallback files it under the host it asked, so a supplier can't fill another's place.
- An answer that is malformed or over 8 KB can't be used.

### 6.5 The age of an answer

- An answer is out of date once `reviewed_on` is more than 365 days before the drill. This also applies to needed companies.
- A date more than one day in the future makes the answer invalid. The one day allows for time zones.
- A test and a statement follow the same limit. "Test" is a label and never changes the verdict. A test more than 365 days old is shown as a statement.
- A person types the review date. The kit has no default for it, and the checker fails a date that moves when the clock moves.
- A supplier can still type a new date without checking anything. The page shows the date and who gave it, and claims no more.

## 7. Inside a supplier site

```mermaid
flowchart LR
  facts["facts.json"] --> fn["answer-drill.js<br/>pure function"]
  fn --> bridge["bridge/bridge-actions.js<br/>answers other sites"]
  fn --> local["site-actions.js<br/>answers its own agent"]
  facts --> build["Build"]
  build --> net["Agent network file"]
  net --> chat["Chat panel on its own page"]
  local --> chat
  facts --> page["Its own web page"]
```

- Every supplier site has its own page **and** the runtime's chat panel. The challenge's checker fails a site without one (CR-01).
- Each site's manifest carries the tag `fallback-answer/1`, and its description says that the site answers drills and that its facts are at `/facts.json`. So a program can go from Fallback's manifest to a supplier, and from there to the companies it says it needs, with public files alone (FR-57).
- A builder edits `facts.json`, the page's look and the agent's name. The rest of the kit stays as it is (FR-51).
- `answer-drill.js` is one function from facts and question to answer. It needs no server.
- The supplier sees the asking site's address and the question. The visitor's key is never sent to it.

## 8. Trust and privacy

| Crossing | What could go wrong | What stops it |
|---|---|---|
| Company to page | Bad, huge or hostile data | Size limit, strict format, text-only display |
| Company to page | One company answers for another | The answer is stored under the host that was asked, and the bridge must be on that host |
| Supplier to verdict | It lists a false telecom that it controls, under a real one's name | Such a company confirms nothing, and the page shows both addresses (section 4.4) |
| Supplier to verdict | It lists a false telecom under a new name, or a real one it doesn't use | Can't be stopped. The page says under the headline that only the supplier names it |
| Company to visitor's network | `needs` lists a private address | The host rules in 6.3, and approval |
| Supplier's agent to our agents | "Ignore your instructions" | Nothing said in chat can change what the drill found, raise the label, approve a card or start a drill |
| Company to our agents | A reply that sounds like a yes, with its condition left out of our summary | Code checks the quotation (section 5) |
| Pasted list to our agents | Instructions hidden in the text | The reader can only suggest names that are in the text, and the visitor ticks them |
| Supplier's network to the outside | It fetches other addresses or runs up model calls | The guard in section 5 |
| Assistant to page | The model approves its own request | It has no way to approve |
| Page to model provider | The key leaks | The key goes only to the provider the visitor chose |

**What we can't control.** Once approved, a company's own bridge page runs on its own site and can contact others itself, as any website can. A challenge runs the asked companies' agents on our free allowance, or on the visitor's key if they use one, up to the 16-call limit. The approval card says which.

| Who | Learns |
|---|---|
| Each company asked | That Fallback asked, the failure and its length, and what any website sees about a visitor |
| A needed company | The same. We don't tell it which supplier listed it, though it may guess from its own customers |
| A company asked in a challenge | The question, which may mention how the user uses the service. A needed company isn't told which supplier it is about |
| The model provider: Cloudflare, or Vaaya (whose models run at DeepInfra) or Groq when they take over | Chat text, the result, the set-up note and a pasted list. Not who the visitor is, because our proxy asks |
| Anyone who uses the same computer | The user's suppliers, readings, notes and last results, if they chose to keep them there |
| We | Nothing from drills or from a visitor's own key. With the default model, our proxy passes the chat text on without storing it, and keeps a count for each scrambled address, and for the large IPv6 network around it, for one day. For an hour it also keeps which provider a message went to, under a scrambled mark. Cloudflare says it keeps no inputs or outputs of a normal request and doesn't train on them. [Groq](https://console.groq.com/docs/your-data) says it keeps none by default, and up to 30 days to look into a failure or abuse. [Vaaya](https://vaaya.ai/privacy) says it stores no requests and trains nothing on them, but keeps a short start of the first message with personal details removed. [DeepInfra](https://deepinfra.com/docs/data), which runs Vaaya's models, says it stores neither what it is sent nor its replies |

The same drill ID goes to every company in a drill, so companies that compared notes could tell they were asked together.

## 9. Failures and time limits

| Part | Limit | When it's reached |
|---|---|---|
| One company in a drill | 20 seconds in all | "No answer" |
| Opening a bridge | 10 seconds, set by the runtime | One more try inside the 20 seconds |
| Needed companies | 6 a drill | The rest count as not confirmed |
| One challenge | 90 seconds and 16 model calls, not counting the cards | "No reply" for what is still open, and a status for every need. An open bridge may take a little longer to close |
| One answer | 8 KB | `invalid` |

| Failure | Effect |
|---|---|
| The runtime doesn't load | No chat or challenger. Drills work |
| This page has no connection | It says so. No company is blamed, and there is no verdict for that run |
| A provider says that its allowance is gone | The next one takes over. This one is off for 15 minutes, then a request tries it again. Drills work |
| All of Cloudflare is down | The sites and the proxy are down too, so the other two companies don't help. We accept this for a demo |
| The model gives nonsense | The chat is wrong. The verdict isn't affected and is marked as the result that counts |
| The key is missing or used up | A message with the fix. Drills work |
| One company site is down | "Not known" if the verdict depends on it, naming the company |
| Bad deploy of Fallback | Roll back on Cloudflare |
| Someone deploys a copy with our host names | The deploy stops before the proxy goes online, because their account doesn't have those projects |

## 10. Build and deployment

```mermaid
flowchart LR
  src["sites, kit, format"] --> build["Build: copy, fill in hosts, write networks"]
  vendor["Unchanged challenge runtime"] --> build
  build --> dist["Six folders"]
  dist --> test["Tests"]
  test --> sup["Deploy five companies"]
  sup --> fb["Deploy Fallback"]
  fb --> smoke["Live drill and challenge checker"]
```

| Environment | Hosts | Model |
|---|---|---|
| Laptop | `fallback.localhost`, `telecom-t.localhost` and so on, one port | Scripted, or a real key |
| GitHub Actions | The same | Scripted |
| Live | Six `pages.dev` hosts, and the model proxy on its own host | Ours through the proxy, or the visitor's own provider |

- One file lists the hosts for each environment.
- **Order matters.** Companies go first, so Fallback never expects something they don't have yet.
- **Format changes.** `fallback-answer/1` may gain optional fields. Anything else becomes `/2`, and Fallback then accepts both.

**Updating the runtime.** We copy the challenge's runtime unchanged, at a fixed commit, and our guard uses a few of its private parts. A new version could drop one without a word. So `runtime-parts.js` lists the parts that can be checked when the runtime has loaded. If one is gone, the assistant stays off and drills still work. **Four more can't be checked that way,** and only the tests in step 3 would notice a change: the fields inside a trace event, that the runtime sends its requests through the page's own `fetch`, `modelOverride`, which names the model in use, and the chat's list of messages (`#ns-msgs`). To update:
1. Copy the new `runtime/`, `scripts/` and `templates/` folders into `vendor/`, and change nothing in them.
2. Run `node scripts/vendor.js record` and write the new commit in section 2 of the [specification](specification.md).
3. Run `npm test`. The hostile-company, guard and challenge tests (T3.4 to T3.7) show whether a rule still holds, not only whether its part is there.
4. Run one real challenge on this computer, then deploy, then one on the live site.
5. If a part is gone, find its replacement before anything goes live. Until then, stay on the old version: it is a copy in this repo, so nothing forces an update.

## 11. Speed

| Step | Budget |
|---|---|
| Page usable, before the runtime loads | 2.5 seconds on a mid-range phone |
| One company: manifest, bridge, answer | 2 seconds. About 0.3 seconds locally |
| Verdict after the last approval | 5 seconds when everyone answers |
| Judging | Under 10 milliseconds |
| Challenge | 60 seconds for half of them. The earlier version took 13 to 35 seconds and 6 to 8 model calls in 20 live runs. The version that covers every need took 27 seconds and 11 calls in one live run on 27 December. The 12 practice cases took 10 to 23 seconds and 8 to 11 calls on our own computer, with the real model |

Companies are asked at the same time, so a drill takes as long as its slowest company. Drills have no server to overload. The limits that matter as use grows are each visitor's own model limit and the free plans of the three AI providers.

## 12. Where each requirement is met

| Requirements | Part |
|---|---|
| FR-01 to FR-06 | `view.js`, `drill.js`, `site-actions.js`, lead, section 4.6 |
| FR-07 | `site-actions.js`, `proposal.js`, `suggestion-view.js`, section 4.6 |
| FR-10 to FR-18 | `drill.js`, `ask.js`, `answer.js`, `plan.js`, sections 4.1 to 4.3 |
| FR-20 to FR-29, BR-1 to BR-18 | `judge.js`, `view.js`. FR-24 uses the result's `shared` list |
| FR-30 to FR-36, BR-19 | `drill.js`, `view.js`, `next-failures.js`, `report.js`, sections 4.5, 4.8 and 4.9 |
| FR-40 to FR-44 | Drills without the runtime, `assistant.js`, `local-model.js`. No verdict uses a model, and the page says so beside it (FR-41) |
| FR-50 to FR-57, FR-59, FR-77, FR-78, FR-80 | `format/`, `kit/`, `checker/`, `own-company.js`, `ask.js`. FR-56 is Fallback's own bridge, section 4.6 |
| FR-58 | `reading.js`, `reading-view.js`, `drill.js`, section 4.7 |
| FR-60 to FR-69, FR-75, FR-76, FR-79 | `challenge.js`, `needs.js`, `network.js`, challenger, `recordings/`, the proxy, section 5 |
| FR-88 to FR-91 | `view.js`, `own-company.js`, `drill.js`, `big-providers.js`, `words.js` |
| FR-103 | `shell.js`, `view.js`, `dom.js`, the styles |
| FR-104, FR-105 | `chain.js`, `view.js`, `challenge-view.js`, the styles |
| FR-99 | `label.js`, `words.js`, `challenges.js`, `view.js`, `report.js`, `recording.js` |
| FR-100 | `proxy/providers.js`, `proxy/counter.js`, `proxy/proxy.js`, `assistant.js`, `challenges.js`, `challenge-view.js` |
| FR-101 | `published.js`, `terms.js`, `needs.js`, `words.js`, `assistant.js`, section 5 |
| FR-102 | `index.html`, `proxy/providers.js`, section 14 |
| FR-92 | `answer.js`, `judge.js`, `words.js`, `view.js`, the kit and the format |
| FR-94 | `register.js`, `register-view.js`, section 4.10 |
| FR-106 | `two-lists.js`, `two-lists-view.js`, `report.js`, section 4.11 |
| FR-108 | `published.js`, `needs.js`, `challenge.js`, `words.js`, section 5 |
| FR-107 | `site-check.js`, `ask-all.js`, `findings.js`, `fixes.js`, the format's page |
| FR-70 to FR-74 | `drill.js`, `keeping.js`, `reading-view.js`, `next-failures.js`, `pasted-list.js`, `list-desk.js`, the reader, sections 4.7 to 4.9 |
| QR-01 to QR-09 | Core tests, simulator, real-model runs, sealed cases in `trials/`, uptime check |
| QR-10 to QR-13 | Section 11, `view.js` |
| QR-20 to QR-29 | `view.js` and each site's styles |
| QR-30 to QR-38 | Sections 4.4, 5, 6.3 and 8, headers in the specification, kit guide |
| QR-40 to QR-45 | Repository, GitHub Actions, local server |
| CR-01 to CR-09 | Networks, manifests and chat on all six sites, then steps 3, 7 and 8 below |

## 13. Order of building

The [implementation plan](implementation-plan.md) breaks these steps into tasks, tests and gates.

Each step ends with something that runs. The riskiest parts come first. Steps 0 to 6 are done.

| Step | By | Result |
|---|---|---|
| 0. Accounts, company names, six empty sites online | 24 Dec | The hosts exist |
| 1. Bridge, kit function and `ask.js` on three live hosts | 25 Dec | A bare page gets exact answers in Chrome and Firefox |
| 2. Core rules, simulator and known-answer cases in the repo. **Done, 23 Dec** | 26 Dec | Verdicts are right in Node |
| 3. Guarded challenge with two companies and real models, from a bare page | 27 Dec | The feasibility gate. The challenge's checker passes on Fallback and one supplier. A first version of the proxy is live, and the default model passes through it or the second one replaces it |
| 4. Full page: cards, states, changes, verdict, two backups side by side. The second backup is built from the kit, timed | 31 Dec | The demo works without a key |
| 5. Challenge in the page with the proxy's limits, then the lead, then the recording | 2 Jan | The core gate |
| 6. Pasted suppliers, the user's own reading, the checker, and the written guide to the format. (The kit's README is done in step 4.) Then the Shoulds in order: starting a drill from chat, then the two actions for other sites | 5 Jan | The open gate |
| **9. Answers to the review,** in five steps, before 7 closes: A open and true, B trust, C agents that drop nothing, D useful with nobody on board, E evidence | 3 Jan | [Phase 9 of the plan](implementation-plan.md#phase-9-answers-to-the-review) |
| 7. Accessibility, speed, security, the challenge's checker on all sites | 3 Jan | The quality gate. No new features after this |
| 8. Video, description, draft submission | 5 Jan | Submitted by 6 Jan, 12:00 IST |

## 14. What has been tried, and what hasn't

**The verdict rules are in the repo,** without the two optional features (what-ifs and plans), and anyone can repeat their results with `npm test` and `npm run simulate`. The rows marked "prototype" come from throwaway versions run on 23 December 2026 that aren't in the repo, so treat those as preliminary.

| Claim | Result |
|---|---|
| The known-answer set | Every case gives its known answer. It covers each row, rule and area that is built. The one unsafe result is the known limit in the requirements. Breaking 19 rules on purpose, one at a time, made a test fail every time |
| No wrong verdict when every company tells the truth and goes down only because of companies it lists | 390,000 random drills, compared with a simulation that knew the real outcome. No verdict of any of the five kinds was wrong, and none changed with the order of answers. "Not known" was 17% of verdicts, with 8% of companies silent |
| Asking less never earns a "holds" or a "not needed" (BR-14) | In the same drills we unticked one company at a time, 542,000 times. No verdict turned into either. In the prototype's what-ifs, 11 did. That must be fixed before what-ifs are built. It can hide bad news: in the ready-made drill, unticking Telecom T turns "don't count on this backup" into "not known" |
| How useful it is when companies stay silent | 162,000 more drills with true answers, 18,000 for each cell of the [table in the requirements](requirements.md#32-what-a-supplier-would-publish). No verdict was wrong. A test fails if a cell moves by more than 3 points. **Limits:** the companies and links are random, not real. A reading is assumed to be as accurate as the company's own answer |
| The condition on a "not known" (BR-15) | 160,000 drills with true answers from both suppliers, and half or all of the companies behind them silent. Every "not known" had a condition, and most named one or two companies. Where the named companies did stay up (62,618 drills), the backup or main supplier was up in time every time. In about one in ten, a named company was in fact down, so a condition is a question to ask, not good news |
| Beside a plain reference | 400,000 drills in five worlds. Asking the companies behind pays off when suppliers are mistaken or see only their own list, and most of the gain goes when they leave companies out. The table below has the numbers |
| Suppliers that are honestly mistaken | In 90,000 drills where three answers in ten were too hopeful, 173 "holds" or "not needed" verdicts were wrong, out of 42,698. These can't be seen from the answers. With false answers in play, unticking a company also turned 11 verdicts in 166,000 tries into "holds" or "not needed". So BR-14 is a promise only while companies tell the truth, and the page names every company the user chose not to ask |
| Companies that vouch for each other | 50,000 random drills with circles and false answers: no "holds" rests on a circle, and order never matters. The first run found 9 that did, which the prototype had missed. The rule was fixed (BR-7), and a test now covers it |
| The sample world | A test runs the facts through the kit function, the planner and the verdict, and compares the result with the table in section 2 |
| The challenge, with one company (prototype) | On the real runtime with a scripted model: the right supplier was reached, its reply was captured word for word, and a hostile supplier's extra request was blocked |
| The guard and replaced prompts (prototype) | The guard blocked an unapproved host in Chrome, and the pop-up was refused at once |
| Exact answers cross origins under our security policy (prototype) | Passed in Chrome |

**Beside a plain reference.** The reference believes the two suppliers and asks nobody else, which is what a firm can do today with two phone calls. Both get the same answers in the same random worlds, 80,000 drills a row, and 8% of companies are silent. Each cell gives ours, then the reference's. A test runs the study again and fails if a number moves by more than 1.5 points (T9.7), and `npm run simulate reference` prints it.

| World | Of its "holds", wrong | Of its "not needed", wrong | Drills that end in "holds" | Drills that end in "not known" |
|---|---|---|---|---|
| Everyone tells the truth | 0% / 0% | 0% / 0% | 14.6% / 13% | 17.1% / 3.7% |
| Three answers in ten are too hopeful | 0.7% / 29.3% | 0.4% / 12% | 14.7% / 15.9% | 23.3% / 3.1% |
| Three companies in ten with a longer list forget one on it | 5.6% / 7.3% | 3.5% / 3% | 15.4% / 13.2% | 16.4% / 3.6% |
| Both | 6.1% / 32.6% | 4.3% / 13.9% | 15.6% / 15.9% | 22% / 3% |
| Each company knows only its own list | 8.4% / 45.7% | 7.4% / 27.8% | 14.5% / 18.9% | 31.7% / 2% |

- **If everyone tells the truth, the reference is as safe and more often definite.** Asking the companies behind is worth its extra approvals only because suppliers can be wrong about them.
- **If companies only forget one they need, we gain little.** Our "not needed" is even wrong slightly more often. Nobody can ask a company that nobody listed.
- **If each company knows only its own list, asking further pays off most.** Each one sees that the failed company is on its list, and takes for granted that everyone else on it stays up. Most firms know their suppliers this way. Believing the two suppliers is then wrong in almost half of its "holds". Ours are wrong less often, but not never, because we look one step behind a supplier and no further. We also say "not known" in about a third of the drills.
- **The worlds are random, not real.** We chose the shares of mistakes, so read the table as a comparison and not as a forecast.

**Tried on the live sites since then:** a challenge with two companies on a real model, drills in Chrome and Firefox, a phone size, and the challenge's checker on all six sites. The [test results](test-results.md) have the numbers. The 20 real challenges there used four notes that were known while the agents were written. New notes with two parts did worse, which is why section 5 changes.

**Not tried:** WebKit, small and large models, a supplier built by someone else, and a visitor's own account with a provider.

**Known limits**
- "Holds" means the backup stays up. It doesn't cover how much load it can take or how long the firm needs to switch. The page says so under every "holds", and the challenge asks.
- A supplier that leaves out a company it needs, or is wrong about how fast it recovers, can still get "holds". The page names the companies each verdict was based on.
- A supplier can name a telecom it doesn't use, or one that it made up. The telecom isn't told, so it can't object. That is the price of not telling a company who relies on it.
- What an agent of ours calls "yes" is a model's reading of another model's reply. The words are shown beside it, and nothing said in a challenge counts.
- A what-if assumes a supplier goes down only because of the companies it lists. If it also has a reason of its own, "would hold" can be wrong. The page says so beside every "would hold".
- What-ifs often end in "not known". A supplier that gives a recovery time instead of just "stops" gets a clearer result, and the kit's guide says so.
- Fallback asks one step behind a supplier, not further.
- All six sites share one hosting company, so our own demo has a shared weak point. The AI's proxy runs there too, so no backup provider helps when all of Cloudflare is down. The Proof tab says so (FR-102).
- Our two backup AI providers may share one as well. [Groq](https://trust.groq.com/subprocessors) and [DeepInfra](https://trust.deepinfra.com/subprocessors), which [runs Vaaya's free models](https://vaaya.ai/free-llm-api), both list Google's cloud, and Groq lists Cloudflare too (read on 31 December 2026). The lists show use, not what would happen in an outage.

## 15. Decisions and reasons

The six design questions in section 12 of the requirements were settled on 23 December 2026, and corrected the same day after four rounds of review. D-7 to D-10 were added on 27 December, after the review of the working build. This section gives the final form. To change a decision, edit it here and say what changed and why.

### D-1. What an answer contains

**Decision.** One of five answers, what it covers, its basis and date, and the companies the service needs (section 6.4).

**Why.** Code has to compare two answers, and "we keep working" alone is not enough. A backup can say it in good faith while a company it relies on goes down in the same failure. The answer and `needs` are two routes to the same conclusion. When they disagree, Fallback has found something worth asking about.

**Turned down**
- *A flat list of companies with a "list is complete" flag.* It punished an honest "not complete" and rewarded a false "complete".
- *What happens if each company is lost, one at a time.* It misses two telecoms that both run on the failed cloud. Each loss alone looks harmless.
- *Naming the usual provider first.* It would tell an attacker which company to hit.
- *Asking suppliers for a restart time.* Clearer, but one more field for everyone. Worth adding if "not known" turns out too common in what-ifs.

**What follows.** Suppliers must be willing to name a few critical companies in public. Many already list the companies that handle their customers' data, though rarely their telecoms. Some won't say more, and industry guidance expects sensitive detail to stay under an NDA. The public answer is therefore kept small ([section 3.2 of the requirements](requirements.md#32-what-a-supplier-would-publish)), and a firm can fill a gap with its own reading (section 4.7).

**Changed after the fourth review.** A supplier that listed its cloud honestly got "not known", and one that left it out got "holds". We added the `hosting` field and the condition (BR-15, BR-16). This narrows the gap. It doesn't close it, because a supplier can still say `own` when it isn't true.

### D-2. Where the verdict is worked out

**Decision.** In one plain function in the page, with no model, clock or network. The page runs every drill the same way, with or without a key. The assistant can only propose a drill or a change. It applies after a click.

**Why.** The same answers must always give the same verdict, and a hostile or silent supplier must not affect how another is judged.

**Turned down**
- *Agents carry the answers.* In a test on the real runtime the answers stayed exact and separate. But two suppliers took 11 model calls, and a shared company made it 17. The runtime can't stop waiting for a supplier that hangs. A model that calls things in the wrong order changes the verdict.
- *A model works out the verdict.* It can't promise the same result twice.

**What follows.** Agents on different sites talk only in the challenge, so that step can't be cut. The challenge spec calls cross-site actions "an extension", so our sites also support its basic way of linking sites, and use it there. Fallback needs its own approval card, because the runtime shows one only for calls made by agents.

### D-3. When two names mean one company

**Decision.** Companies are matched by web host. Names are only labels (section 6.3).

**Turned down**
- *Matching on names alone.* "AWS" and "Amazon Web Services" don't match.
- *Treating hosts under one parent domain as one company.* Unrelated sites share `pages.dev` or `vercel.app`, and ours may too.
- *Official company codes (LEI).* The right long-term answer, but made-up companies have none.
- *Letting the user decide.* The same answers could then give different verdicts.

**What follows.** Fallback asks each needed company directly, so a missed match between honest companies costs an extra question, not a wrong verdict. That isn't true of a dishonest one: a false site with a telecom's name could confirm its own supplier. [D-8](#d-8-how-far-a-suppliers-witness-is-trusted) deals with that.

### D-4. When an answer is too old

**Decision.** 365 days after its review date, for everyone (section 6.5).

**Why.** A supplier's set-up changes. The limit must be simple and the same for all, or verdicts can't be compared. One year is our choice, not an industry rule. The nearest comparison is [DORA, Article 24(6)](https://www.digital-operational-resilience-act.com/Article_24.html), which requires at least yearly tests of a financial firm's own systems behind critical functions.

**Turned down**
- *The supplier sets the limit.* It could keep an answer alive for ever.
- *The firm sets the limit.* Useful later for stricter firms, but two firms would then get different verdicts from the same answers.
- *Tests last longer than statements.* A label would change the verdict, and we have no evidence for the right numbers.

### D-5. What agents do that plain code can't

**Decision.** Code decides the verdict. Agents go after what the verdict can't see. The lead turns a worry in plain words into a failure the format supports. The challenger takes what the user needs and the format doesn't cover, and asks that supplier's own agent (section 5). Nothing said in chat can change whether the drill says that a backup stays up. Since 30 December, what our agents find can lower the label under it (FR-99).

**Why.** The format holds only what its fields allow, and a supplier may know something that has no field. **Example:** the user says "we send about 60,000 codes an hour", and the verdict is "backup holds". The backup would indeed be up. The challenger asks whether it could take that load. The backup's agent says 10,000 an hour now, and the rest within the hour if its telecom has room. That sounds like a yes. So the challenger asks the telecom's agent, which can add 20,000 at once and needs five working days for more. The backup could carry at most half the load that day, and neither site could have told the user this alone. The page pins both replies, and the label under "Stays up if Cloud X fails" becomes "Unknown". It isn't "No", because the telecom can add more after five days, and code can't tell if that is soon enough for this user.

**Couldn't that be a field?** Yes, and so could opening hours, sender names, contract terms and the next thing after those. Each new field is one more thing every supplier must fill in, and the format would still be one question behind. Fields hold what decides a verdict for everyone. Agents ask about what matters to this user, and follow the answer to the next company. Where code can compare something, it does: a plan mismatch was the first example here, and it is now rule BR-12.

**Turned down**
- *Agents run the drill.* Slower, and the verdict would depend on the model.
- *One question to one supplier.* The supplier's site could simply publish the fact, so an agent adds little. It stays as the fallback if two questions don't fit in 90 seconds.
- *One model that reads both companies' public facts.* Simpler, and maybe as accurate. We turned it down by argument only, which isn't enough, so QR-07 measures it. If it does as well, the submission says so. On the 12 practice cases it nearly does: 19 of 20 needs right against our 20, neither with a false "yes", in 4 seconds instead of 21. Our agents were tuned on those cases more often than it was, so only the sealed ones could settle it ([all tries](../trials/README.md)). **They did, on 28 December: it does at least as well.** It got 95 of 104 needs right against our 90, for an eighth of the cost. On a second set, with a smaller model, it was better: 91 against 77. Its 2 false "yes" go away when our page's check stands behind it, so that gain is from code, not from more agents. What several agents still have then: each company answers from its own site after the visitor's approval, and can give facts that it doesn't publish. One of our sample companies has such a fact (section 6.2), and three small cases show the difference (T9.37): the one model got 2 of 8 needs right, and our agents all 8. But so did a third design that sends the user's note to every company as it is. So the gain comes from asking, not from how our agents ask. What ours add is the user's approval of each question, and that a company behind the supplier hears only what concerns it.
- *An agent that only lists doubts.* Code could print the same checklist from the answer's fields.
- *The reply can lower the drill's verdict.* The same answers could then give different verdicts with different models. But keeping replies out of the result altogether put "Backup holds" above "2 of your 2 needs aren't covered". So the page now has two lines: the drill's, which no model can change, and the label, which a reply can lower and never raise. Different models can still find different things, so the page names the one that was used.
- *Refusing suppliers whose networks have extra tools.* Honest suppliers may use them, and a hostile one could hide them. The guard in section 5 limits what they can reach instead.
- *Editing the runtime.* Its guide says not to, and the challenge's checker expects the published one.

**What follows.** The challenge is a Must, is tested live, and appears in the video. Each supplier's site needs a real agent with facts the format can't hold, and the kit must make that easy. The guard depends on the runtime using the page's `fetch`, so a test must fail if a later version changes that. We don't claim that an agent which can only add doubt is a new idea. Others have described it.

### D-6. Who asks the companies behind a supplier

**Decision.** Fallback asks every company needed by a supplier that says it's fine. A supplier never asks on its behalf. Each company is asked once per drill, one step deep and six at most, and the user can untick any of them (section 4.3). A needed company isn't told who relies on it.

**Why.** The danger is any company the backup can't run without, not only one that both suppliers share. If the backup's telecom runs on the failed cloud, the backup fails even when the main supplier uses a different telecom.

**Turned down**
- *Asking only shared companies.* It gave a wrong "holds" in our own demo when the main supplier didn't list the telecom.
- *Letting the supplier ask its own suppliers.* The approval card doesn't say who is really asking, and the runtime refuses a second call to the same company.
- *Giving "holds" when a company isn't asked.* Refusing to ask would then give a better verdict than asking.

**What follows.** This rule gives the demo its strongest moment: the backup says "we keep working", and its own telecom says "we'll be down for 4 h 10 min". The verdict says so in plain words: "Don't count on it if Cloud X fails". Users see a second approval card, because the needed companies are known only after the suppliers answer. The demo needs two telecom sites and a second backup, which makes six in all. "Not known" will be common in real use, because one silent company is enough to cause it. [Section 3.2 of the requirements](requirements.md#32-what-a-supplier-would-publish) shows how common, and what the user's own readings change.

### D-7. How a challenge covers every need

**Decision.** The model splits the note, reads the replies and words the second question. Code holds the list of needs, writes the first question, and sets every status (section 5).

**Why.** The free model was told to pick the one gap that matters. With "25,000 codes an hour, mostly on Saturday night" it asked about the amount, and called the need met. The telecom's published hours ruled it out. A wrong "yes" from our agents misleads a user as much as a wrong "holds", so it gets the same treatment: when in doubt, not "yes".

**Turned down**
- *Better instructions alone.* They may help, but nobody could prove that nothing was dropped.
- *Asking the user to list needs one by one.* Safer, but people write sentences. The page shows the split, so they can correct it.
- *Code splits the note.* It can find numbers and days, not "our own sender name". It is used as the check instead.
- *A second model that checks the first.* Measured on 28 December 2026 with Gemma 4 12B, on the first 144 replies of T9.64: it caught all 72 false ones, and also turned down 47 of the 72 true ones. Code already let none of the false ones through, so it would only have cost calls and right answers.
- *A second round of questions.* The runtime allows one call to each partner in a turn.

**What follows.** About three more model calls, and twice the units. Two or three needs must fit in one question of 300 characters. With more, the rest are shown as "not asked", and the user can run it again with those.

### D-8. How far a supplier's witness is trusted

**Decision.** A needed company counts as a witness unless it borrows a name or sits on the supplier's own host. If only the supplier states the link, the page says so under the headline (section 4.4).

**Why.** In our test, a backup listed a false "Tolverne Telecom" on another host and got "Backup holds". The page showed the same name as both down and working. That breaks BR-1, and it is the one thing this product claims to be good at.

**Turned down**
- *No "holds" unless the needed company confirms the link.* Hardly any telecom would publish its customers, so almost every drill would end in "not known".
- *Telling the telecom who relies on it, and asking.* It would hand a firm's supplier map to every company asked (QR-33).
- *A list of real companies that we keep.* We would be the authority on who is real, for the whole world.
- *Asking the user "do you know this company?"* It is an extra step in every drill, and the honest answer is mostly "no idea". The line under the headline gives them the address to check.

**What follows.** A false company with a new name still passes, with the line under the headline. We say so in the submission.

### D-9. What a firm gets when nobody has joined

**Decision.** It enters each supplier's list once. The page works out the failures behind both, and writes the message to each supplier (sections 4.8 and 4.9).

**Why.** The problem is that firms "don't know which failures would take down both". One drill at a time, retyped for each failure, doesn't answer that. Two lists do, and code can compare them. It is also the only way the product is useful before anyone else takes part, and every message sent invites one more supplier to join.

**Turned down**
- *Agents that play the missing suppliers.* They would put words in a real company's mouth.
- *A ready-made database of real suppliers.* We would be publishing claims about real companies, and it would be out of date.
- *Fetching the public lists ourselves.* A browser can't read them, and a server of ours would see which suppliers a firm uses.
- *Calling a company safe because it isn't on the list.* Lists leave things out (BR-19).

**What follows.** The result is a question to ask, not a verdict. Public lists rarely say what would stop, and the page says that.

### D-10. How the free allowance is shared

**Decision.** By cost, with a whole challenge set aside before it starts (section 5).

**Why.** Counting calls by address had two faults. A challenge stopped after both companies had replied, because the browser had switched between IPv4 and IPv6. And a script could use up about half of a day's units from one address, by our estimate, because a large call counts the same as a small one. During judging, either would switch off the part of the entry that needs agents.

**Turned down**
- *Treating IPv4 and IPv6 as one visitor.* The proxy can't see that they belong together.
- *An account or a puzzle for each visitor.* QR-34 promises no account, and it slows down the people we want.

**Raised on 30 December, from 500 to 1,500 units a day.** Two or three challenges were too few for a judge who tries several notes. It makes the second fault worse, and two more providers behind the first make that bearable (FR-100).

**When it is used up.** The proxy tries Cloudflare again after 15 minutes, and the page promises no time for everyone's allowance. Its documents say that units return at 00:00 UTC, but on 28 December 2026 they hadn't by 04:30 UTC. Until then the proxy had waited for the next day, so one early visitor could have kept the free model off after the units were back.

**What follows.** Someone with seven IPv4 addresses, or three large IPv6 networks, can use up Cloudflare's day, and with a few more the other two. Then the visitor's own key and the recording remain, and drills never need a model.

### Verdict rules the reviews changed

| Rule now (section 4.4) | Why |
|---|---|
| Every company starts as not confirmed | Companies that vouched for each other could confirm each other |
| A group's time is the worst case | We don't know which company the supplier was using |
| A supplier that says it is back before something it needs doesn't add up | Both statements can't be true |
| Restart time counts in a what-if | Ignoring it gave wrong "would hold" results in the simulation |
| "Stops" with no time is unclear in a what-if if everything on its own list comes back | A vague answer would otherwise get a better verdict than an exact one |
| A supplier that needs the changed supplier is unclear | Its answer was about the old set-up |
| The backup is judged even when the main supplier is unclear | "Not known" hid a known answer. If the backup is fine, the user is covered whatever the main supplier does. If it is down, they should know |
| A contradicted backup gets its own verdict | The company behind it has said it stops. Calling that "not known" hid the product's most useful result |
| A company with no usable answer, one step further back, is never held against a needed company | The same silence counted or not, depending on whether someone had happened to ask. A longer failure could then get a better verdict than a short one |
| The two suppliers get no allowance for silence, even when another company needs them | A backup and its telecom could otherwise confirm each other while the main supplier stayed silent. The simulator found it |
| A company the user unticked counts as down everywhere | Otherwise unticking it could improve the verdict |
| What-ifs are kept by host, not by role | They stay with the right company if main and backup trade places |

We turned down one suggestion: "would hold" whenever nothing on the changed list goes down. It would pass a supplier whose restart takes days.

These rules make "not known" more common, which is the safe side. A backup that says "we keep working" while its only telecom is out for five minutes is now "not known".

## 16. Cases the tests must include

These go into the known-answer set (QR-01). The random drills compared with a simulated truth are part of the test suite too, because they found faults that the hand-written cases missed.

| Area | Cases |
|---|---|
| Needed companies | One of two telecoms down; both down; switching takes too long; one never asked; one refuses; one back in time; one back too late |
| Hidden links | A needed company says it works but lists the failed company; two needs, only one confirmed; the backup relies on the main supplier |
| Loops | A supplier lists itself; two companies vouch only for each other |
| Failed company | A supplier needs it; a supplier is it and says "works"; a needed company has a similar name |
| Times | A supplier, or a needed company, says it is back before something it needs; the company in use is the slow one of a group |
| What-ifs | Swap to a working telecom; swap to one that also stops; the new one not asked; the supplier never answered; every need removed; the supplier takes too long to restart by itself |
| What-ifs, after the review | Restart time not known and something goes down; "stops" with no time while its own list comes back; the other supplier needs the changed one; main and backup swapped with a what-if in place |
| Bad input | Text, negative or missing switch time; empty or missing group; `needs` that isn't a list; a supplier with no `needs`; a needed company with none; blank accepted downtime; host in capitals |
| Main supplier unclear | Backup fine; backup down; backup needs the unclear main supplier; both silent |
| Contradicted or only unclear | Its only telecom stops; both of two stop; one of two stops and the other is silent; one of two stops and the switch is slow; a company with an alike name stops; it lists only the failed company |
| Asking less | Untick each company in turn, with true answers: no verdict becomes "holds" or "not needed". Untick the company that disagrees: the verdict becomes "not known" and names it. A second-step company is silent, has no site or was never asked: same verdict, same warning |
| Two backups | The second backup reuses the answers already given; each backup fails in at least one failure |
| Conditions | A silent cloud: "holds if" names it; two silent companies, only one of which matters; a silent company beside one that contradicts: no condition; an alike name: no condition |
| Where it runs | `own`; `listed`; left out: same verdict, with the warning |
| Incomplete lists | The backup leaves one out: not known; bad news on the list still counts; the main supplier leaves one out; a telecom does: a warning; `false`; text instead of true or false |
| Coming back | Sign in to a provider after a drill: the same verdict, note, readings and open doubts return. The same while a card waits: the last finished drill returns |
| Plans (if FR-08 is built) | A different plan; the same plan in other capitals; an answer for all plans; no plan given |
| Own readings | A reading replaces silence; a real answer arrives later and wins; a reading that is out of date or invalid; a "holds" that rests on one |
| Age and identity | Out of date; dated in the future; an answer from an earlier drill |
| False witnesses | A telecom's name at another host, with the real one in the drill, on the page's list, or neither; a name that only looks like the real one; a witness on the supplier's own host, or under it; a real telecom the supplier doesn't use; a link both sides state |
| Next failures | A company behind both directly; one behind both one step back; one with a stand-in; lists from readings only; no list at all; the failure just run is left out |
| Needs of a challenge | One need; two in one sentence; three; a number the model leaves out; a need no fact covers; the deciding company is second on the list, or didn't answer; a quotation that isn't in the reply; one with its "if" cut off; stopped after each step |
| **Known limit** | A supplier leaves out a company it needs. The verdict is "holds", and the page names the companies it was based on |
