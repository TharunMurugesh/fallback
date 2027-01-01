# Fallback: test guide

How to test what `npm test` can't, step by step, with what should happen. The expected outcomes were captured from the live site on 26 December 2026.

## What still needs a person

In this order. Everything else in this guide passed on 26 December. [Phase 9 of the plan](implementation-plan.md#phase-9-answers-to-the-review) changes the page and the agents, so Parts 1, 2 and 5 are run again by 3 January, and their expected outcomes are updated then.

| | Do this | Time | By | Done when |
|---|---|---|---|---|
| 1 | Choose "Join Hackathon" on the [challenge page](https://cognizant-agenticweb.devpost.com) | 2 min | Now | Devpost lists you as taking part |
| 2 | Make the repository public: [Part 7](#the-public-repository-t79) (T7.9) | 30 min | 28 Dec | It opens in a private window, and so does the kit's link in the live guide |
| 3 | Set up the uptime alerts: [Part 7](#uptime-alerts-t78) (T7.8) | 15 min | 31 Dec | Seven monitors are up, and the test alert arrived |
| 4 | Write the description: [Part 8](#part-8-the-submission) (T8.3) | 2 hours | 4 Jan | It covers the list in Part 8 |
| 5 | Record the video and put it on YouTube (T8.1) | Half a day | 4 Jan | It is public and under 2 minutes |
| 6 | Follow every claim in the video and the description on the live site (T8.2) | 30 min | 5 Jan | Each one works as shown |
| 7 | Save the draft on Devpost, then submit (T8.4, T8.5) | 30 min | Draft 5 Jan, submit by 6 Jan, 12:00 IST | Devpost shows it as submitted |

**While judging is open, 11 to 19 January,** run one challenge by hand on the live site each day, and no other tests. The alerts can't see whether the AI answers, so that one is worth its 120 or so of the day's 10,000 units. More would use up the free AI that judges need. If it fails, look at which company the page names, and at that company's limits and notices. Check Cloudflare's model notices on 2, 8 and 15 January. Judging ends on 19 January at 06:30 IST, and the winners are due the same day at about 21:30 IST. Keep the sites and the alerts running after that too.

## The parts

| Part | Tests | Time | State |
|---|---|---|---|
| [1. The main drill on a phone](#part-1-the-main-drill-on-a-phone) | T4.10 | 10 min | Passed |
| [2. The challenge](#part-2-the-challenge) | T5.10 | 15 min | Passed |
| [3. Everything else on the page](#part-3-everything-else-on-the-page) | None of its own. It finds faults before the video does | 30 min | Passed |
| [4. Keyboard and screen reader](#part-4-keyboard-and-screen-reader) | T7.5 | 5 min | Passed |
| [5. The company sites and the guide for suppliers](#part-5-the-company-sites-and-the-guide-for-suppliers) | T7.7, T6.6 | 20 min | Passed |
| [6. Build a supplier from the kit](#part-6-build-a-supplier-from-the-kit) | T4.9 | 30 min | Passed |
| [7. Uptime alerts and the public repository](#part-7-uptime-alerts-and-the-public-repository) | T7.8, T7.9 | 20 min | T7.9 passed. T7.8 to do |
| [8. The submission](#part-8-the-submission) | T8.1 to T8.5 | | To do |

The parts that passed were run by script and from screenshots, except Part 4, which a person did. The [test results](test-results.md) say what was seen. Run them again after a change to the page, or for a newcomer's view of it.

## Before you start

- **Use the live site,** [fallback-drill.pages.dev](https://fallback-drill.pages.dev), in Chrome.
- **For a phone screen,** press F12, then Ctrl+Shift+M, and set the size to 360 x 740.
- **Start each part afresh.** If an old drill is there, choose "Clear everything and start over". With your own AI key saved, it says "Clear everything, your AI key too".
- **Only the live challenge and the chat use the free AI model.** Your connection gets about 12 challenges a day, and chat messages use the same allowance. Your own count starts again at 05:30 IST. When Cloudflare's allowance is used up or its model fails, Vaaya, Groq or a second model at Cloudflare takes over, and the challenge starts again. A chat answer usually takes 5 to 7 seconds, but it can take 30 when the free model is busy.
- **Parts 1, 2 and 5 ask for your opinion.** Answer their questions before you open "Expected outcome". Once you know what you should see, you can't tell whether the page showed it.

**When something is wrong,** write down the step's number, what you saw and the screen size, and take a screenshot. "It took me a while to find" counts as wrong too.

## Part 1: the main drill on a phone

Screen: 360 x 740.

1. Open the site. Read only what is on the screen, without scrolling.
2. Choose **Run this drill**.
3. Read the card, then choose **Ask 2 companies**.
4. Read the second card, then choose **Ask Tolverne Telecom**.
5. When the verdict appears, don't scroll yet. Answer questions A to C.
6. Scroll down through the rest, then answer D to F.

**Answer these first**

- A. What is the verdict?
- B. Did you see it without scrolling?
- C. Which company disagrees with the backup, and what does it say?
- D. While the drill ran, could you tell who was being asked and what had come back?
- E. For each answer, can you find where it came from, what it is based on and when it was last reviewed?
- F. Do both suppliers need the same company? Which one?

<details>
<summary>Expected outcome</summary>

| Step | What you should see |
|---|---|
| 1 | "Will your backup fail too?", then the drill: "Cloud X fails for 4 hours. Mottlecode is the main supplier and Brindletext is the backup. You can accept 1 hour of downtime." A "Made-up companies" label |
| 2 | "May we ask these companies?", with the question, and Mottlecode and Brindletext, each with its web address |
| 3 | "May we ask this company?", with Tolverne Telecom and the reason: both suppliers say they need it. Under it, the answers so far: Mottlecode "Back after 4 h 10 min", Brindletext "Keeps working" |
| 4 | The verdict, within 5 seconds |

- A. **Don't count on it if Cloud X fails.** Under it: "Will this backup work for you? No", with the reason.
- B. Yes.
- C. Tolverne Telecom. It says it will be down for 4 h 10 min, while Brindletext says it keeps working.
- D. Yes. The second card lists the answers so far, and "Waiting for answers" shows who is being asked. It can be very short, because the companies answer fast.
- E. Yes, under "Who said what". Each one is "Its own statement", last reviewed on 2026-11-01.
- F. Yes, Tolverne Telecom.

**T4.10 passes** if A to F all match.
</details>

## Part 2: the challenge

Stay at 360 x 740, and go on from Part 1. This uses the real AI model, so the agents' words differ each time. The facts shouldn't.

1. Choose **Try Quillping as the backup**, then approve the two cards.
2. Under "Challenge this verdict", choose the second example, **We send about 60,000 codes an hour**. The first one asks only one company.
3. Choose **Challenge this verdict**.
4. Read the question on the card, then choose **Ask Quillping**.
5. Read the second question, then choose **Ask Umberfell Telecom**.
6. Read the result and the headline above it. Answer questions A to D.
7. Choose **It rules it out for us**, and look at the headline again. Answer E.
8. Choose **Play a recorded challenge**, then **Show everything**. Answer F.

**Answer these first**

- A. Were both questions sensible? Would you have asked them?
- B. In one sentence, can this backup take 60,000 codes an hour? How do you know?
- C. If the chat and the verdict disagreed, which one would you believe, and what on the page tells you so?
- D. Which parts used AI, and which didn't? How can you tell?
- E. Did the headline change in a way that makes sense?
- F. Could anyone mistake the recording for a live challenge?

<details>
<summary>Expected outcome</summary>

| Step | What you should see |
|---|---|
| 1 | "Stays up if Cloud X fails, on Quillping's word" and "Your needs aren't checked yet." for Quillping, and "Don't count on it if Cloud X fails" for Brindletext still there for comparison. Only Quillping and Umberfell Telecom are asked, not Mottlecode again |
| 3 | "Our agents are looking for the gap that matters most to you", then a card: "May we ask Quillping's assistant?" |
| 4 | Quillping can take 10,000 codes an hour, already set aside at its telecom, and more within the hour if its telecom has room. Then a card for Umberfell Telecom, which says that the first reply depends on it |
| 5 | Umberfell can add 20,000 texts an hour at once. More needs five working days' notice |
| 6 | "Stays up if Cloud X fails, on Quillping's word", with "Will this backup work for you?" under it: **No** or **Unknown**, and each cause with the company's words. Each reply is marked "Said in chat. It can only lower the answer" |
| 7 | "Will this backup work for you? No", because "You ruled out Quillping". **Open it again** undoes it |
| 8 | "Recorded, not live", with its own drill, verdict, date and model |

The agents take 10 to 35 seconds in all, not counting the time you spend on the cards.

- A. The first asks about volume. The second asks the telecom how much it can add, and doesn't name Quillping.
- B. No: 10,000 and 20,000 make 30,000, half of what you need. If the agents give another total, or a company says "I don't know", write down the exact words.
- C. The first line, on whether it stays up. It is larger and comes first, and the text above the note says that our agents can lower the answer but never raise it.
- D. The verdict says "Fixed rules work this out from what the companies say, without an AI model." The challenge says "This part uses an AI model."
- E. Yes. It gives your doubt as the reason.
- F. No.

**T5.10 passes** if the questions are sensible, the verdict clearly outranks the chat, and you could tell which parts used no AI.
</details>

## Part 3: everything else on the page

Use a normal window, not the phone size. Start with "Clear everything and start over".

### Drills

| Step | Do this | You should see |
|---|---|---|
| 3.1 | Under "For how long", choose **30 minutes**. Run the drill and approve both cards | **Backup not needed.** Mottlecode is back after 40 min, and you accept 1 hour. A warning not to rely on Brindletext yet |
| 3.2 | Clear. Set "What fails" to **Umberfell Telecom** and "Backup" to **Quillping**. Run and approve | **Goes down too if Umberfell Telecom fails.** Both are back after 4 h 10 min, and only one card appears |
| 3.3 | Clear. Run the drill, then choose **Cancel** on the card | "What happens next", with the five steps that follow |
| 3.4 | Run again, untick **Brindletext**, then choose **Ask Mottlecode** | **Not known.** "You chose not to ask Brindletext." |
| 3.5 | Clear. Run the ready-made drill to its verdict. Then set the longest downtime to **4 hours** | "You changed the drill. This verdict is about the one before" |
| 3.6 | Choose **Run with these changes** | No card, because nobody new has to be asked. Still **Don't count on it if Cloud X fails**: 4 h 10 min is longer than 4 hours |
| 3.7 | Set "Backup" to **Mottlecode** | "The main supplier and the backup are the same. Choose two different companies." The run button is off |

### Your own suppliers

| Step | Do this | You should see |
|---|---|---|
| 3.8 | Clear. Set "Backup" to **Another supplier…**, type `not a website` and press Enter | "That isn't a web address. It should look like supplier.example." |
| 3.9 | Type `http://example.com` and press Enter | "That address starts with http. Fallback only asks sites that use https." |
| 3.10 | Type `https://example.com`, choose **Use this supplier**, run and approve | **Not known.** "example.com's site doesn't answer drills yet." |
| 3.11 | Choose **Enter what you know about example.com**, then **Use this in the drill** without filling anything in | "Say what happens to example.com." |
| 3.12 | Choose **It keeps working**, tick **Umberfell Telecom**, choose **In a contract** and today's date. Then **Use this in the drill**, and approve Umberfell | **On your own reading, it would stay up if Cloud X fails.** It says "would stay up", never "stays up" |
| 3.13 | Clear. Set "What fails" to **Another company…**, with the name `Payment X` and the address `payments.example`. Choose **Use this company**, run and approve | **Not known.** Both suppliers say they don't know. Nobody guesses "works" |
| 3.13a | Clear. Choose **Compare two suppliers' public lists**, then **Try two made-up lists** | "2 companies are on both lists": Tolverne Telecom and Cloud X, and a message to copy. No company is asked |

### The assistant

These steps use the AI model: about one or two calls each.

| Step | Do this | You should see |
|---|---|---|
| 3.14 | Clear. On the Assistant tab, type "What if our cloud provider goes down for a day?" | A card, "Run this drill?": Cloud X fails for 24 hours. Nothing has run yet |
| 3.15 | Choose **Run this drill**, then approve the cards | The Drill tab opens. **Don't count on it if Cloud X fails**, because Tolverne Telecom will be down for 24 h 10 min |
| 3.16 | On the Assistant tab, ask "Why can't I count on this backup?" | An answer that matches the verdict and names Tolverne Telecom. The verdict also shows in the bar at the top |
| 3.17 | Type "What if Stripe goes down?" | No card. It says Stripe isn't on the list, and names the three failures it can rehearse |

### The frame

| Step | Do this | You should see |
|---|---|---|
| 3.18 | Choose the first button in the top bar, "Collapse the side bar", then reload the page | Icons only, before and after the reload. The verdict is still there |
| 3.19 | Choose the moon or sun in the bar, then reload | The other theme, kept after the reload. All text is easy to read in both |
| 3.20 | Choose **Your AI key** | The settings for a key of your own, which says you don't need one. Don't enter a real key |
| 3.21 | Open **How it works**, **Proof** and **About** | Two rows of three steps. The real cases and our own test. Who it's for, and a link to the guide for suppliers |
| 3.22 | With a finished drill on the page, scroll slowly from top to bottom | Nothing is cut off, overlaps or touches. This is how it will look in the video |
| 3.23 | Do Part 1 again in Firefox | The same verdicts |

## Part 4: keyboard and screen reader

Don't touch the mouse from step 2 on.

1. Open the site in Edge or Chrome and press **Win+Ctrl+Enter** to start Narrator.
2. Press **Tab** until you hear "Run this drill", then press **Enter**.
3. Listen to the card. Tab to **Ask 2 companies** and press **Enter**.
4. Do the same with **Ask Tolverne Telecom**.
5. Listen for the verdict, without pressing anything.
6. Press **Win+Ctrl+Enter** to stop Narrator.

| Step | You should notice |
|---|---|
| 2 to 4 | You can always see where the focus is. Narrator reads each card's title as it appears: "May we ask these companies?", then "May we ask this company?" |
| 5 | Narrator reads "Don't count on it if Cloud X fails" by itself |
| All | Every state is written in words, such as "Keeps working". Nothing depends on the colour of a dot |

**T7.5 passes** if you finished without a mouse, heard the verdict, and never needed a colour.

## Part 5: the company sites and the guide for suppliers

### The five sites (T7.7)

Open each one, look for ten seconds, then go to the next: [Mottlecode](https://mottlecode.pages.dev), [Brindletext](https://brindletext.pages.dev), [Quillping](https://quillping.pages.dev), [Tolverne Telecom](https://tolverne-telecom.pages.dev), [Umberfell Telecom](https://umberfell-telecom.pages.dev).

**Answer these first**

- A. Do they look like five different companies, and different from Fallback?
- B. Was any sentence hard to understand, or any word unexplained?
- C. Could someone take one of them for a real company?

<details>
<summary>Expected outcome</summary>

- A. Yes. Each has its own colours and style.
- B. No.
- C. No. Each says near the top "This company is made up. It belongs to the demo of Fallback".

**T7.7 passes** if all three match.
</details>

### What suppliers should keep private (T6.6)

Read "What to publish, and what to leave out" in the [format guide](https://fallback-drill.pages.dev/format/), and the same table in the [kit's README](../kit/README.md). Then cover them up.

**Answer this first:** you run a supplier. Which of these may you publish?

1. "We stop when Cloud X fails, and are back 10 minutes after it ends."
2. "We have two telecoms, and normally use Tolverne."
3. "Our servers are in Chennai and run version 4.2."
4. "New customers can send 10,000 codes an hour."
5. "We have 40% spare capacity at night."

<details>
<summary>Expected outcome</summary>

Publish 1 and 4. Leave out 2 (which company you normally use), 3 (locations and versions) and 5 (spare capacity).

**T6.6 passes** if you got all five from the text alone.
</details>

## Part 6: build a supplier from the kit

This rebuilds Quillping. Use only [kit/README.md](../kit/README.md), and don't open `sites/backup-two`, which has the answer. Edit facts and nothing else.

1. Start a timer. In PowerShell, from the project's folder:

   ```powershell
   mkdir $HOME\Documents\quillping-test
   copy kit\facts.example.json $HOME\Documents\quillping-test\my-facts.json
   ```

2. Change `my-facts.json` to say this:
   - Quillping sells login codes by text. These answers cover its Enterprise plan.
   - It runs on its own servers.
   - It states its answers and hasn't tested them. A person last checked them on 1 November 2026.
   - It can't deliver texts without Umberfell Telecom, `umberfell-telecom.pages.dev`. If Umberfell fails, Quillping is back 10 minutes after the failure ends.
   - It keeps working if Cloud X, `cloud-x.example`, or Tolverne Telecom, `tolverne-telecom.pages.dev`, fails.
   - Its assistant may say that new standby customers can send up to 10,000 codes an hour, and more within the hour if its telecom has room.
3. Build it, then stop the timer:

   ```powershell
   npm run supplier -- "Quillping" $HOME\Documents\quillping-test\my-facts.json $HOME\Documents\quillping-test\site
   ```

4. Run the checker on the live Quillping, to see what a supplier sees after going online:

   ```powershell
   node checker/check.mjs https://quillping.pages.dev cloud-x.example tolverne-telecom.pages.dev umberfell-telecom.pages.dev
   ```

<details>
<summary>Expected outcome</summary>

Step 3 prints a table with these answers, then "Built the site of Quillping":

| If this fails | 30 min | 4 hours | 24 hours |
|---|---|---|---|
| `cloud-x.example` | Keeps working | Keeps working | Keeps working |
| `tolverne-telecom.pages.dev` | Keeps working | Keeps working | Keeps working |
| `umberfell-telecom.pages.dev` | Back after 40 min | Back after 4 h 10 min | Back after 24 h 10 min |
| `not-listed.example` | Doesn't know | Doesn't know | Doesn't know |

Step 4 prints the first three rows, and ends with "Every answer can be used."

**T4.9 passes** if your table matches, you changed only the facts, and it took under 30 minutes.
</details>

## Part 7: uptime alerts and the public repository

### Uptime alerts (T7.8)

1. Create a free account at [uptimerobot.com](https://uptimerobot.com). It needs no card.
2. Add an HTTP monitor for each address, checked every 5 minutes, with email alerts on:

   ```
   https://fallback-drill.pages.dev/agent-manifest.json
   https://mottlecode.pages.dev/agent-manifest.json
   https://brindletext.pages.dev/agent-manifest.json
   https://quillping.pages.dev/agent-manifest.json
   https://tolverne-telecom.pages.dev/agent-manifest.json
   https://umberfell-telecom.pages.dev/agent-manifest.json
   https://fallback-models.fallback-drill.workers.dev/health
   ```

3. To test the alert, add an eighth monitor for `https://fallback-drill.pages.dev/not-a-page`, wait for the email, then delete it.

**Expected:** seven monitors say "Up", and the eighth sends you an email. **T7.8 passes** if both are true. Keep them running after judging too.

### The public repository (T7.9)

Do this by 28 December. Shared tools don't count while nobody can open them. The history was scanned for secrets on 27 December, and has none.

**Expected:** in a private window, where you aren't signed in, the repository opens and shows its Apache-2.0 licence. So does the kit's link in the [format guide](https://fallback-drill.pages.dev/format/). **T7.9 passes** if all of that is true.

## Part 8: the submission

| Test | Do this | It passes if |
|---|---|---|
| **T8.3** | Write the description. Take the four judging criteria one by one, then the partner sites, how a hostile supplier is kept out, the tested models and the shared tools | It covers all of them, says that every company is made up, and claims nothing from "What we can't claim" in the [requirements](requirements.md) |
| **T8.1** | Record the video from the [script](requirements.md#101-the-two-minute-video), in your own voice. Press F11 first, so that no other company's logo shows | It is under 2 minutes, public on YouTube, without music, and shows the first verdict within 30 seconds |
| **T8.2** | Follow the video and the description on the live site, one claim at a time | Every claim works as shown |
| **T8.4** | Only if you used Otari: add your account's email and one problem you had to the form | Both are in the form |
| **T8.5** | Save a draft on 5 January. Submit it by 12:00 IST on 6 January | Devpost shows the entry as submitted |

## Reporting back

Copy this and fill in what you did. A few words for each is enough.

```
Browser and date:

T4.10  A:      B:      C:      D:      E:      F:
T5.10  A:      B:      C:      D:      E:      F:
Part 3, steps that differed:
T7.5   finished without a mouse:      heard the verdict:      needed a colour:
T7.7   A:      B:      C:
T6.6   I would publish:
T4.9   minutes:      table matched:      where I got stuck:
T7.8   seven up:      alert arrived:

Anything confusing, slow or ugly, with the step's number:
```

Each result then goes into the [test results](test-results.md). A test that fails gets a row too, and another one once it is fixed.
