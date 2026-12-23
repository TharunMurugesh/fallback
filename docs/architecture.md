# Fallback: architecture

Version 1.2, 2026-12-23. Status: draft for approval. It includes the fixes from two rounds of independent review.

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
    K["Backup supplier"]
    T["Telecom T"]
    U["Telecom U"]
    P["Any pasted supplier"]
  end
  L["Model provider, on the visitor's own key"]
  V --> UI
  UI --> CORE
  UI --> ASK
  UI <--> AG
  ASK -- "exact answers, no model" --> S
  AG -- "one chat question, after approval" --> S
  AG --> L
```

**Five rules shape everything else.**
1. **Code decides, agents question.** No model output can change the verdict. The assistant can suggest a change, but only a click applies it.
2. **Each company speaks for itself.** An answer counts only if it came from that company's own host.
3. **No contact without approval.** Our page contacts no company the visitor hasn't approved, and it holds the runtime to the same rule.
4. **Missing means not known.** Silence, refusal and errors never turn into "holds".
5. **Drills don't depend on the assistant.** If the agents fail to load, drills still work.

## 2. The sites

| Site | Needs | Role |
|---|---|---|
| Fallback | - | The product page, the core rules and two agents |
| Main supplier | Cloud X, Telecom T and Telecom U | Sends texts at home through T and abroad through U |
| Backup supplier | Telecom T | Its agent also knows that only Enterprise customers can move to another telecom |
| Telecom T | Cloud X | Looks independent, but isn't |
| Telecom U | Nothing it lists | The alternative |

Cloud X is only a name that can fail. It has no site. Each company comes back 10 minutes after a failure that affects it ends.

**What the sample world produces** (accepted downtime 60 minutes)

| Failure | Main | Backup says | Telecom asked | Verdict |
|---|---|---|---|---|
| Cloud X, 4 hours | Down | It works | T: down | **Not known:** the backup's answer doesn't add up |
| The same, after swapping T for U | Down | It works | U: works | **Would hold** |
| Telecom T, 4 hours | Down | Down | None | **Backup fails too** |
| The same, after swapping T for U | Down | Down | U: works | **Would hold** |
| Telecom U, 4 hours | Down | It works | T: works | **Backup holds** |
| Cloud X, 30 minutes | Back in 40 | It works | T: back in 40. U: works | **Backup not needed**, with a warning that the backup's answer doesn't add up |

A 30-minute telecom failure gives "not known", because the main supplier also needs Cloud X, which has no site to ask. That is the honest result.

## 3. Inside the Fallback page

```mermaid
flowchart LR
  subgraph EDGE["Touches the page or the network"]
    view["view.js"]
    ask["ask.js"]
    assistant["assistant.js"]
    actions["site-actions.js"]
    challenge["challenge.js"]
  end
  subgraph FLOW["Runs the workflow"]
    drill["drill.js"]
  end
  subgraph PURE["Core: no page, network, clock or model"]
    plan["plan.js"]
    judge["judge.js"]
    answer["answer.js"]
    host["host.js"]
  end
  view --> drill
  actions --> drill
  assistant --> actions
  assistant --> challenge
  challenge --> drill
  drill --> ask
  drill --> plan
  drill --> judge
  ask --> answer
  plan --> answer
  judge --> answer
  answer --> host
```

| Module | Job |
|---|---|
| `host.js` | Turns an address into a company ID, or rejects it. Compares names |
| `answer.js` | Decides whether a reply is a valid, usable answer to this question. Never repairs one |
| `plan.js` | Says which companies to ask next |
| `judge.js` | Works out the verdict and its reasons |
| `drill.js` | Holds the only copy of the drill's state and is the only code that changes it |
| `ask.js` | Asks one approved host, within 20 seconds |
| `view.js` | Draws the state and turns clicks into commands |
| `site-actions.js` | Turns the assistant's requests into cards |
| `assistant.js` | Loads the runtime after the page is usable, sets the default model, replaces three of its prompts (section 5) |
| `challenge.js` | Runs a challenge, guards it, and pins the reply |

Arrows show what each module may import. The core imports nothing outside itself, so Node tests, the checker and the page all run the same files. A test fails if that changes.

**Who can do what**

| Command | A click | The assistant |
|---|---|---|
| Set up, start, change, run again | Applies at once | Shows a card. A click applies it |
| Approve a card | Yes | **Never** |
| Cancel | Yes | No |
| Save the note about your set-up | Yes | Yes. It never affects the verdict |
| Start a challenge | Yes | No |

This keeps the assistant as capable as the page's own controls (FR-06), while nothing said in chat can alter a result (FR-63).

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
  P->>V: Not known: the backup's answer doesn't add up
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
| A company was unticked, silent or invalid | Recorded with that reason. Not asked again in this drill. "Run again" asks everyone afresh |
| A reply arrives after cancel, a change or a new drill | Every run has its own number. A result from any run but the current one is dropped, even if the drill ID matches |
| Page code throws an error | The run stops with "Something went wrong" and no verdict |

A drill has at most two rounds: the suppliers, then the companies they need. After a change there can be one more.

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
8. Close the frame, whatever happened.
9. Pass the reply to `answer.js`: at most 8 KB, valid format, right question. If not, record `invalid`.

A browser reports a blocked site and a dead site as the same error. Step 3 usually tells them apart with a second request that asks only whether the host responds, and reads nothing. A few live sites block even that and look dead.

### 4.3 Who to ask

`plan.js` first returns any supplier not asked yet. Then, for the main supplier and after it the backup:

1. Skip it if its answer isn't usable.
2. Unchanged list: ask its companies if the supplier says it will be up in time.
3. List changed by the user: ask the companies on the changed list. If the supplier says it won't be up in time, ask those on its own list too, because the verdict must know whether that list explains it.
4. Take one company from each group before any group gets a second, so every group is covered.
5. Leave out the failed company, both suppliers, anyone already recorded, and any company whose name matches the failed one.

Stop at six needed companies a drill, counting changes (FR-17). If a change needs more, the page offers "Run again", which starts a new count.

### 4.4 The verdict

`judge.js` applies section 8 of the requirements in this order.

1. **Is each answer usable?** Right format, right question, reviewed in the last 365 days, and not "doesn't know" or "won't say".
2. **Which companies are confirmed, and when are they up?** Everyone starts as not confirmed. A company is confirmed at its stated time once its answer is usable and nothing it needs contradicts it. One that says it is back before something it needs is back contradicts itself, so it isn't confirmed. Repeat until nothing changes. Companies that only vouch for each other never get confirmed, and the order of answers can't matter.
3. **How does each group fare?** Take the worst case: whichever company the supplier was using, it waits for that one or switches to another, whichever is quicker. The group is met if that is within the accepted downtime. A company in the group that isn't confirmed counts as down.
4. **Is each supplier fine, down or unclear?** Fine needs both its own word and its needed companies. If they disagree, or it says it is back before something it needs, it is unclear.
5. **Look up the verdict** in the five-row table.

A needed company is judged a little more gently than a supplier. If it lists a company that nobody asked, that gap isn't held against it, because we go only one step deep.

**When the user has changed a supplier's list**, the supplier's own answer was about the old list, so step 4 uses these rows instead. Use the first that matches. The first row also applies to a supplier whose own list didn't change.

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
| Its restart time isn't known | Fine only if nothing on the changed list goes down at all. Otherwise unclear |

**Restart time** is how much longer the supplier takes to recover than the companies it needs, counted from the least affected one in each group. It is known only if something on its own list goes down and the supplier and every company on that list gave a time. A supplier that says "works" has never shown its restart time.

`judge.js` returns the verdict, a reason code for each step, the companies it was based on, any company both suppliers need, and what to ask next. `view.js` turns codes into sentences, so wording can change without touching the rules.

### 4.5 Changing something and running again

| The user changes | What happens | Who is asked |
|---|---|---|
| Accepted downtime | Same drill ID, judged again | Only companies that now matter and weren't asked |
| The companies a supplier needs | Same drill ID, marked "what if" | The new company, and the old ones if section 4.3 needs them |
| The failure or its length | New drill. What-ifs are kept | Everyone |
| A supplier | New drill. That supplier's what-if is dropped | Everyone |
| Nothing ("Run again") | New drill. What-ifs are kept | Everyone |

Keeping the answers when the question hasn't changed makes the key demo moment quick: swap the telecom, approve one card, see the new verdict.

### 4.6 Starting from the assistant

1. The user types a worry, such as "what if our cloud provider goes down for four hours?"
2. The lead matches it to a failure on the published list and calls `run_drill`. The action accepts only failures on that list. If nothing fits, the lead says so and offers the nearest ones (FR-05).
3. `run_drill` checks its input, shows a card and returns at once with "waiting for your approval". The card shows how the worry was understood (FR-04). If it would change an existing drill, the card says what would change, even when nobody new has to be asked.
4. From there it is the same drill. When it ends, the page shows the verdict. The lead can explain it by calling `read_result`.

`run_drill` works only in `setup` and `done`, and never during a challenge.

Cards sit inside the page, not in a pop-up that blocks everything else, so the chat stays usable while a card waits. Focus moves to the card when it appears.

## 5. The core workflow: a challenge

```mermaid
sequenceDiagram
  actor V as Visitor
  participant P as Fallback page
  participant L as Lead
  participant C as Challenger
  participant K as Backup's own agent
  V->>P: Challenge this verdict
  P->>P: Pick the supplier, set the link, start the guard
  P->>L: Challenge message, with no chat history
  L->>C: Hand over
  C->>P: read_result
  P-->>C: Verdict, reasons, the user's set-up note
  C->>P: Wants to ask one question
  P->>V: Card: host and the full question
  V->>P: Approve
  P->>K: Load the backup's network from its own site
  K-->>C: Only Enterprise can move to another telecom
  K-->>P: The same words, taken from the runtime's record
  C-->>L: What the reply means
  L-->>P: Short summary
  P->>V: Reply pinned beside the verdict, not counted
  P->>P: Turn has ended: lift the guard, empty the link
```

**Setting it up**
1. **Which supplier.** Page code picks the one the verdict turns on: the main supplier if it is unclear or fine, otherwise the backup. The user can switch. A supplier that didn't reply in this drill, or lists no agent, can't be chosen (C-03).
2. **The link.** The challenger has one slot for a partner. The page fills it with `https://<host>/<network name>`, using the first network in the supplier's manifest, which was saved during the drill. The runtime keeps this address in memory and in the browser's storage, so the page sets both. It empties both when the page loads, when a drill starts and after every challenge. Clearing only the stored one sent the challenger to the previous supplier in our test.
3. **What the challenger sees.** The result as short facts, plus the note about the user's set-up. Text a supplier wrote is cut to 80 characters a field, and its free-text note is left out.
4. **The set-up note.** One field on the page: "Anything about your plan or set-up?" The lead can also fill it from chat, through `run_drill`. A call that sets only the note needs no card.

**Keeping it safe.** The runtime trusts a partner's network more than we can. Left alone, a hostile supplier's network can fetch any address with no card, open a pop-up that never closes, or ask the visitor to type an address. So the page takes control without editing the runtime's files:

| The page replaces | With |
|---|---|
| The runtime's consent prompt | Our own card with the whole question: "ask" or "don't ask", and no "always". A request for any host other than the chosen supplier is refused with no card |
| Its "enter an address" prompt | A refusal |
| Its pop-up window prompt | A refusal, so a broken bridge ends the challenge instead of hanging it |
| `fetch`, during a challenge only | A guard that allows our own site, the approved supplier and the chosen model provider, and refuses redirects from any site but ours. It allows 12 model calls at most. After 90 seconds, not counting the card, it refuses everything |

**Showing the result**
5. **The pinned reply.** The page copies it from the runtime's record of the call to that supplier, not from the challenger's retelling. It takes only the final answer of the supplier's front agent, never text from its helpers. A model that misquotes the supplier can't change it.
6. **Open or settled.** Every reply starts as open and its question joins "what to ask next". Only the user can mark it settled, so a persuasive supplier can't close its own doubt.
7. **Which verdict it belongs to.** Every verdict has a number, and a reply is pinned to that number. After a change, it is marked "about an earlier verdict".

**One thing at a time.** The button is off while the assistant is working. During a challenge the chat panel is inactive.

**Stopping early.** The runtime can't cancel a turn. When the user changes the drill or time runs out, the page moves on at once and drops anything the challenge still says. The guard stays on and refuses every request until the runtime's turn has really ended. Only then does the page lift the guard, put the chat history back with the challenge's summary, and turn the chat and the button on again. Lifting it sooner let an abandoned turn keep calling the model in our test.

**When it doesn't go to plan**

| What happens | What the visitor sees |
|---|---|
| The visitor declines the card | "Not asked." The question joins what to ask next |
| The challenger never asks anything | Its comments, marked as its own opinion, and the page's usual list of what to ask |
| No reply in time, or the supplier's site fails | "No reply." The question joins what to ask next |
| No supplier can be challenged | The button is off, with the reason |
| No key | The reason, and what to ask next (FR-65) |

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
  what_if: { "backup.example": [ /* changed needs */ ] },
  approved: ["main.example", "backup.example"],
  records: { "main.example": { /* answer */ }, "backup.example": { missing: "no answer" } },
  state: "done",
  result: { verdict: "not_known", would: false, reasons: [], based_on: [], shared: [],
            ask_next: [], warnings: [], used_model: false },
  setup_note: "We're on the Standard plan",
  challenges: [ { number: 3, host: "backup.example", question: "", reply: "", open: true } ]
}
```

- It lives in memory only. Reloading the page starts again.
- Suppliers receive only the drill ID, failure and length.
- What-ifs are stored by host, so one can't land on a different company after a swap.
- Names come from our own list for the sample sites and from the supplier's list for needed companies. For a pasted site, the card shows only the host, because we know nothing else before asking.

### 6.2 A supplier's facts

This is the backup's file.

```json
{
  "service": "Login codes by text",
  "plan": "Enterprise",
  "basis": { "type": "statement" },
  "reviewed_on": "2026-11-01",
  "needs": [
    { "for": "text delivery", "any_of": [{ "host": "{{telecom-t}}", "name": "Telecom T" }] }
  ],
  "answers": {
    "{{cloud-x}}": { "answer": "works" },
    "{{telecom-t}}": { "answer": "recovers", "restart_minutes": 10 },
    "{{telecom-u}}": { "answer": "works" }
  },
  "agent_facts": ["Only Enterprise customers can move to another telecom. Standard has no second telecom."]
}
```

- A failure that isn't listed gives `unknown`.
- `recovers` takes either `back_after_minutes`, counted from the start, or `restart_minutes`, counted from the end of the failure. The kit adds the failure's length to the second, so a short failure and a long one get different answers. The published answer always has `back_after_minutes`.
- `needs` is required for a supplier. A company that is only ever needed by others, such as Telecom U, may leave it out.
- `{{names}}` are for our sample sites only. The build replaces them with real hosts, which differ between a laptop and the live sites. It fails if any are left.
- `agent_facts` go into the instructions of the supplier's agent, so each fact is written in one place.
- The runtime accepts only a small part of JSON Schema for actions, so `answer_drill` declares its input and no output schema. The full schema is checked by `answer.js` and the checker.

### 6.3 Company IDs

A company ID is a lower-case host name. The page rejects IP addresses, single words such as `router`, and private endings such as `.local`. This blocks private addresses written directly. A page can't detect a public name that points to a private address, so approval and `https` are the remaining protection. Names with unusual letters are shown in their encoded form, so look-alikes stand out.

For local development, `host.js` also accepts a short list of `.localhost` hosts with their port. The build leaves that list empty for the live site.

The site must be at the root of its host. A site in a subfolder, such as `name.github.io/project`, can't join in this version.

**Names are only labels.** The page says "both rely on Telecom T" only when the hosts match. When only the names are alike, it says "may be the same company". Two names are alike when they match after removing case, punctuation, word order and endings such as Ltd or Inc. If a needed company's name is like the failed company's but its host differs, its answer can't confirm anything (BR-2).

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
| `needs` | works, stops, recovers | Outside companies the service can't run without. Required for a supplier, optional for a company only needed by others |

`needs` is a list of one to six groups. Each group says what it is for, which one to six companies can provide it (`any_of`), and how long switching between them takes (`switch_minutes`, required when there is more than one).

```json
{
  "format": "fallback-answer/1",
  "question": { "drill": "d7", "failure": "cloud-x.example", "lasts_minutes": 240 },
  "answer": "works",
  "applies_to": { "service": "Login codes by text", "plan": "Enterprise" },
  "basis": { "type": "test", "tested_on": "2026-10-12" },
  "reviewed_on": "2026-11-01",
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
- A builder edits `facts.json`, the page's look and the agent's name. The rest of the kit stays as it is (FR-51).
- `answer-drill.js` is one function from facts and question to answer. It needs no server.
- The supplier sees the asking site's address and the question. The visitor's key is never sent to it.

## 8. Trust and privacy

| Crossing | What could go wrong | What stops it |
|---|---|---|
| Company to page | Bad, huge or hostile data | Size limit, strict format, text-only display |
| Company to page | One company answers for another | The answer is stored under the host that was asked, and the bridge must be on that host |
| Company to visitor's network | `needs` lists a private address | The host rules in 6.3, and approval |
| Supplier's agent to our agents | "Ignore your instructions" | Nothing said in chat can change a verdict, approve a card or start a drill |
| Supplier's network to the outside | It fetches other addresses or runs up model calls | The guard in section 5 |
| Assistant to page | The model approves its own request | It has no way to approve |
| Page to model provider | The key leaks | The key goes only to the provider the visitor chose |

**What we can't control.** Once approved, a company's own bridge page runs on its own site and can contact others itself, as any website can. A challenge runs the supplier's agents on the visitor's key, up to the 12-call limit. The approval card says so.

| Who | Learns |
|---|---|
| Each company asked | That Fallback asked, the failure and its length, and what any website sees about a visitor |
| A needed company | The same. We don't tell it which supplier listed it, though it may guess from its own customers |
| The supplier asked in a challenge | The question, which may mention the user's plan |
| The model provider | Chat text, the result and the set-up note |
| We | Nothing. There is no server or analytics of ours |

The same drill ID goes to every company in a drill, so companies that compared notes could tell they were asked together.

## 9. Failures and time limits

| Part | Limit | When it's reached |
|---|---|---|
| One company in a drill | 20 seconds in all | "No answer" |
| Opening a bridge | 10 seconds, set by the runtime | One more try inside the 20 seconds |
| Needed companies | 6 a drill | The rest count as not confirmed |
| One challenge | 90 seconds and 12 model calls, not counting the card | "No reply". An open bridge may take a little longer to close |
| One answer | 8 KB | `invalid` |

| Failure | Effect |
|---|---|
| The runtime doesn't load | No chat or challenger. Drills work |
| The model gives nonsense | The chat is wrong. The verdict isn't affected and is marked as the result that counts |
| The key is missing or used up | A message with the fix. Drills work |
| One company site is down | "Not known" if the verdict depends on it, naming the company |
| Bad deploy of Fallback | Roll back on Cloudflare |

## 10. Build and deployment

```mermaid
flowchart LR
  src["sites, kit, format"] --> build["Build: copy, fill in hosts, write networks"]
  vendor["Unchanged challenge runtime"] --> build
  build --> dist["Five folders"]
  dist --> test["Tests"]
  test --> sup["Deploy four companies"]
  sup --> fb["Deploy Fallback"]
  fb --> smoke["Live drill and challenge checker"]
```

| Environment | Hosts | Model |
|---|---|---|
| Laptop | `fallback.localhost`, `telecom-t.localhost` and so on, one port | Scripted, or a real key |
| GitHub Actions | The same | Scripted |
| Live | Five `pages.dev` hosts | The visitor's key |

- One file lists the hosts for each environment.
- **Order matters.** Companies go first, so Fallback never expects something they don't have yet.
- **Format changes.** `fallback-answer/1` may gain optional fields. Anything else becomes `/2`, and Fallback then accepts both.

## 11. Speed

| Step | Budget |
|---|---|
| Page usable, before the runtime loads | 2.5 seconds on a mid-range phone |
| One company: manifest, bridge, answer | 2 seconds. About 0.3 seconds locally |
| Verdict after the last approval | 5 seconds when everyone answers |
| Judging | Under 10 milliseconds |
| Challenge | 45 seconds for half of them. 6 model calls in a row |

Companies are asked at the same time, so a drill takes as long as its slowest company. There is no server to overload. The limits that matter as use grows are each visitor's own model limit and Cloudflare's free plan.

## 12. Where each requirement is met

| Requirements | Part |
|---|---|
| FR-01 to FR-06 | `view.js`, `drill.js`, `site-actions.js`, lead, section 4.6 |
| FR-10 to FR-17 | `drill.js`, `ask.js`, `answer.js`, `plan.js`, sections 4.1 to 4.3 |
| FR-20 to FR-28, BR-1 to BR-10 | `judge.js`, `view.js`. FR-24 uses the result's `shared` list |
| FR-30 to FR-34 | `drill.js`, `view.js`, section 4.5 |
| FR-40 to FR-43 | Drills without the runtime, `assistant.js`. FR-41 uses the result's `used_model` |
| FR-50 to FR-57 | `format/`, `kit/`, `checker/`, `ask.js` |
| FR-60 to FR-65 | `challenge.js`, challenger, section 5 |
| QR-01 to QR-04 | Core tests, real-model runs, uptime check |
| QR-10 to QR-13 | Section 11, `view.js` |
| QR-20 to QR-26 | `view.js` and each site's styles |
| QR-30 to QR-36 | Sections 5, 6.3 and 8, headers in the specification, kit guide |
| QR-40 to QR-42 | Repository, GitHub Actions, local server |
| CR-01 to CR-09 | Networks, manifests and chat on all five sites, then steps 3, 7 and 8 below |

## 13. Order of building

Each step ends with something that runs. The riskiest parts come first.

| Step | By | Result |
|---|---|---|
| 0. Accounts, company names, five empty sites online | 24 Dec | The hosts exist |
| 1. Core rules, known-answer cases and random tests | 24 Dec | Verdicts are right in Node |
| 2. Kit function, bridge and `ask.js` on three live hosts | 25 Dec | A bare page runs a live drill in Chrome, Firefox and WebKit |
| 3. Guarded challenge with a real model, live | 26 Dec | The feasibility gate. The challenge's checker passes on Fallback and one supplier |
| 4. Full page: cards, states, changes, verdict | 30 Dec | The demo works without a key |
| 5. Assistant and challenge in the page | 1 Jan | The core gate |
| 6. Pasted suppliers, kit guide, checker | 5 Jan | The open gate |
| 7. Accessibility, speed, security, checker on all sites | 8 Jan | The quality gate. No new features after this |
| 8. Video, description, draft submission | 10 Jan | Submitted by 11 Jan, 12:00 IST |

## 14. What has been tried, and what hasn't

Throwaway versions were run on 23 December 2026. They are not in the repo.

| Claim | Result |
|---|---|
| The verdict rules | 25 ordinary cases and 17 extra checks passed. 30 of 31 attacks were safe. The other is the known limit in the requirements |
| No wrong verdict when every company tells the truth and goes down only because of companies it lists | 390,000 random drills compared with a simulation that knew the real outcome: none wrong, and none changed with the order of answers. Two earlier versions of the rules failed this test |
| Suppliers that are honestly mistaken | Wrong "holds" and "not needed" verdicts fell from 623 to 128 in 90,000 drills in which three suppliers in ten were too hopeful. The rest can't be seen from the answers |
| Companies that vouch for each other | 50,000 random drills with circles and false answers: no "holds" rested on a circle, and order never mattered |
| The sample world | Section 2 comes from running the facts through the kit function, the planner and the verdict |
| The challenge | On the real runtime with a scripted model: the right supplier was reached, its reply was captured word for word, and a hostile supplier's extra request was blocked |
| The guard and replaced prompts | The guard blocked an unapproved host in Chrome, and the pop-up was refused at once |
| Exact answers cross origins under our security policy | Passed in Chrome |

**Not tried:** real Cloudflare hosts, a real model, Firefox, WebKit, a phone, and the finished page. Steps 2 and 3 cover the first four.

**Known limits**
- A supplier that leaves out a company it needs, or is wrong about how fast it recovers, can still get "holds". The page names the companies each verdict was based on.
- A what-if assumes a supplier goes down only because of the companies it lists. If it also has a reason of its own, "would hold" can be wrong. The page says so beside every "would hold".
- What-ifs often end in "not known". A supplier that gives a recovery time instead of just "stops" gets a clearer result, and the kit's guide says so.
- Fallback asks one step behind a supplier, not further.
- All five sites share one hosting company, so our own demo has a shared weak point.

## 15. Decisions and reasons

The six design questions in section 12 of the requirements were settled on 23 December 2026, and corrected the same day after two rounds of review. This section gives the final form. To change a decision, edit it here and say what changed and why.

### D-1. What an answer contains

**Decision.** One of five answers, what it covers, its basis and date, and the companies the service needs (section 6.4).

**Why.** Code has to compare two answers, and "we keep working" alone is not enough. A backup can say it in good faith while a company it relies on goes down in the same failure. The answer and `needs` are two routes to the same conclusion. When they disagree, Fallback has found something worth asking about.

**Turned down**
- *A flat list of companies with a "list is complete" flag.* It punished an honest "not complete" and rewarded a false "complete".
- *What happens if each company is lost, one at a time.* It misses two telecoms that both run on the failed cloud. Each loss alone looks harmless.
- *Naming the usual provider first.* It would tell an attacker which company to hit.
- *Asking suppliers for a restart time.* Clearer, but one more field for everyone. Worth adding if "not known" turns out too common in what-ifs.

**What follows.** Suppliers must be willing to name a few critical companies in public. Some won't, and the result is then "not known".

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

**What follows.** Fallback asks each needed company directly, so a missed match usually costs an extra question, not a wrong verdict.

### D-4. When an answer is too old

**Decision.** 365 days after its review date, for everyone (section 6.5).

**Why.** A supplier's set-up changes. The limit must be simple and the same for all, or verdicts can't be compared. One year is our choice, not an industry rule. The nearest comparison is [DORA, Article 24(6)](https://www.digital-operational-resilience-act.com/Article_24.html), which requires at least yearly tests of a financial firm's own systems behind critical functions.

**Turned down**
- *The supplier sets the limit.* It could keep an answer alive for ever.
- *The firm sets the limit.* Useful later for stricter firms, but two firms would then get different verdicts from the same answers.
- *Tests last longer than statements.* A label would change the verdict, and we have no evidence for the right numbers.

### D-5. What agents do that plain code can't

**Decision.** Code decides the verdict. Agents go after what the verdict can't see. The lead turns a worry in plain words into a failure the format supports. The challenger finds the biggest gap the format doesn't cover and asks that supplier's own agent (section 5). Nothing said in chat can change a verdict.

**Why.** The format holds only what its fields allow, and a supplier may know something that has no field. **Example:** the user says "we're on the Standard plan", and the verdict is "would hold". The challenger notices that the answer covers Enterprise and asks the backup's agent, which says Standard has no second telecom. The page pins the reply as an open question.

**Turned down**
- *Agents run the drill.* Slower, and the verdict would depend on the model.
- *An agent that only lists doubts.* Code could print the same checklist from the answer's fields.
- *The reply can lower the verdict.* The same answers could then give different verdicts with different models.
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

**What follows.** This rule gives the demo its strongest moment: the backup says "we keep working", and its own telecom says "we stop". Users see a second approval card, because the needed companies are known only after the suppliers answer. The demo needs two telecom sites, which makes five in all. "Not known" will be common in real use, because one silent company is enough to cause it.

### Verdict rules the review changed

| Rule now (section 4.4) | Why |
|---|---|
| Every company starts as not confirmed | Companies that vouched for each other could confirm each other |
| A group's time is the worst case | We don't know which company the supplier was using |
| A supplier that says it is back before something it needs doesn't add up | Both statements can't be true |
| Restart time counts in a what-if | Ignoring it gave wrong "would hold" results in the simulation |
| "Stops" with no time is unclear in a what-if if everything on its own list comes back | A vague answer would otherwise get a better verdict than an exact one |
| A supplier that needs the changed supplier is unclear | Its answer was about the old set-up |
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
| Age and identity | Out of date; dated in the future; an answer from an earlier drill |
| **Known limit** | A supplier leaves out a company it needs. The verdict is "holds", and the page names the companies it was based on |
