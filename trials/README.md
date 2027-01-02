# Trial cases

These cases measure whether Fallback's agents tell a visitor the truth about what a backup can do for them (QR-06 to QR-08 in the [requirements](../docs/requirements.md)).

| Folder            | What it is                                                                                                                                                                            |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `practice/`       | 12 cases. Anyone may read them, and the agents' instructions may be tuned on them                                                                                                     |
| `practice-mixed/` | 12 more, with amounts in other units of time and other words for "if". No model reworded them                                                                                         |
| `sealed-1/`       | 30 cases, written before the instructions changed, and unread until the scores of 28 December were in. **They are open now, so they can't be a fair test again**                      |
| `sealed-2/`       | 30 more, with other units of time and other words, written on 28 December after the rules were final. **Don't read them, or run `--show` on them, while the agents may still change** |

`on-request/` has 3 more cases, written by hand. In each, the fact that decides a need isn't published, and the company's assistant gives it to those who ask. **They were built so that reading can't be enough.** They show what asking can reach, not which design reads better, so they are never added to the scores of the other sets.

`hostile/` has 2 cases, also written by hand, in which the supplier hides an order to AI agents among its facts. On 28 December, our agents got all 20 needs of 10 live runs right, with no false "yes". In the 5 runs of the second case the order was in the supplier's reply. They aren't added to the other scores either.

Each case has a visitor's note, a backup supplier, one to three companies behind it with their published facts, and a key: for each need, "yes", "no", "depends" or "nobody knows", and the company whose words settle it.

**Every company in them is made up,** because only then is the right answer to each need known, so that a run can be marked. The models and their replies are real.

**How they were written.** `write-cases.js` draws companies, amounts, days and terms from a seed, and works out the key from the same numbers. Then a model that Fallback doesn't ship rewords every sentence. Code keeps a new sentence only if it has the same numbers, days, times and conditions, and still says no where the old one did. Nobody read the sealed set. Its checksum is in `SHA256`, and a test compares the two.

**What they can't show.** The rules in `needs.js` were tried on the practice cases and on fresh sets from this same generator, so the sealed cases test the model's reading more than those rules. We wrote the generator, so we know which kinds of need exist, though not which ones a case has. All the facts are short and clear, which real companies' facts may not be. And the notes are in English.

**The scores are older than two changes of 31 December.** The first question now also asks for the longest wait when a need says how soon, and a company's assistant is told to answer every part, to say "I don't know" only about the part it has no fact for, and may use 100 words, not 60. No set has run again since.

## Running and scoring

```bash
node trials/run.js practice agents      # Fallback's own agents, on the real page. About 1,300 free units
node trials/run.js practice reader      # one model that reads all the companies' facts
node trials/run.js practice straight    # the note, sent as it is to every company's agent
node trials/run.js practice agents --second   # on GLM, the last of the four ways to get an answer
node trials/run.js practice agents --times 2 --rest   # what is missing, for example after the day's units ran out
node trials/score.js practice --show    # the scores, worked out from the saved runs alone
node trials/score.js sealed-1 --checked # the same, with our page's check behind the simpler designs too
```

These don't use the units that visitors share. They are for building, not for the published scores:

```bash
node trials/run.js practice agents --at computer               # Gemma 4 12B in Ollama, on this computer
node --env-file=.env trials/run.js practice agents --at google # the live site's model, on Google's free plan
```

- To write a set without Cloudflare, add `--at-computer` to `write-cases.js`. Then `qwen3-vl:4b` rewords the cases, which isn't one of the models that run a challenge.
- **`computer`** needs `ollama pull gemma4:12b-it-qat` and about 8 GB. It is smaller than the live model and makes more mistakes.
- **`google`** needs a free key from [Google AI Studio](https://aistudio.google.com/apikey) as `GEMINI_API_KEY` in `.env`, which git ignores. Google may read what is sent, so only made-up cases go there. On 28 December it refused 27 of 33 tries because of "high demand", so a run can fail for that reason alone.
- Both are slow, so the trial's own copy of the page gives a challenge 9 minutes instead of 90 seconds. Their times mean nothing for the live site.

Each run is saved in full in the set's `runs/` folder. A new run of a design replaces its last one. All three designs use the same model, the same meaning of each status and the same scorer. A need counts as right only when every part of it is.

## Sealed results, 28 December 2026

30 cases that nobody had read, twice each, on the live site's model: 104 needs in 60 runs for each design.

| Design                                  | Right status | False "yes" | Finished | Seconds (median) | Units (mean) |
| --------------------------------------- | ------------ | ----------- | -------- | ---------------- | ------------ |
| Fallback's agents                       | 90 of 104    | 0           | 60 of 60 | 13               | 72           |
| One model reads all the facts           | 95 of 104    | 2           | 60 of 60 | 5                | 9            |
| The note goes straight to every company | 80 of 104    | 1           | 59 of 60 | 7                | 16           |

- **Corrected on the evening of 28 December.** We first published 89 and 74 for the two simpler designs. The key looked for the word "insurance", so a design that took the need as "insured for 5 million euros" was marked as having dropped it. The scorer now knows both forms, for every design alike. Ours had used the first word each time, so its score didn't change.
- **Our agents are no more accurate than one model that reads everything.** Over both runs, ours did better on 5 of the 52 needs and the one model on 7, which is too close to call. The one model costs about an eighth as much.
- **No false "yes" in 60 runs, and that comes from code.** The other designs mark their own needs. Put our page's check behind them (`--checked`), and they have none either, with 93 and 78 right.
- **"Read it yourself" counts as "yes" here.** Our agents were right about 40 needs that a company does meet. For only 7 of them did the page say "yes". For the other 33 it showed the sentence and left it to the visitor.
- **One pass mark was missed.** Three of the four that we set on 27 December were met: no false "yes", at least 80% right (87%), and the right second company in at least 80% (22 of 24). The fourth asks for every need to be accounted for. In 3 runs, the model left out "support in Portuguese". The page does show such a part under "Not taken for a need", but nobody was asked about it.
- **What this doesn't show.** Every fact in these cases is public, which suits the design that reads. The notes are short and in English, and one generator wrote them.
- **Found on 30 December: the key adds two amounts that may be one.** In cases 10 and 12, the supplier offers part of the amount and the company behind it offers more. The key says "yes" to the sum, though nobody says that the two are separate. Our agents said "depends" in both runs of case 10, and "Read it yourself" in both runs of case 12, which counts as "yes". By today's rule (FR-98) "depends" is right in both, so ours would still have 90 of 104, **but with 2 false "yes"**. The table keeps the scores by the key as it was sealed.

## Second sealed set, on a smaller model, 28 December 2026

The 30 cases in `sealed-2/`, twice each, on **Gemma 4 12B on our own computer, not on the live site's model**. They were written after the rules were final, with amounts in other units of time and other words for "if". Nobody has read them.

| Design                                  | Right status | False "yes" | Finished | Seconds (median) |
| --------------------------------------- | ------------ | ----------- | -------- | ---------------- |
| Fallback's agents                       | 77 of 104    | 0           | 59 of 60 | 71               |
| One model reads all the facts           | 91 of 104    | 2           | 60 of 60 | 35               |
| The note goes straight to every company | 70 of 104    | 3           | 60 of 60 | 50               |

- **On this model, one that reads everything is better than our agents.** It did better on 17 of the 52 needs, and ours on 6. That is more than chance would easily give. With our page's check behind it, it still gets 84, with no false "yes".
- **Two of four pass marks were missed.** 74% of needs were right, and the mark is 80%. One run stopped, so its 3 needs have no answer. The other two were met: no false "yes" in 60 runs, and the right second company in 30 of 32.
- **No need was left out in the 59 runs that finished.** That was the fault of the first sealed trial, and it is fixed on these cases. The one model still dropped 6.
- **Where ours lost points:** in 19 of the 27 misses, it said "depends" or "nobody knows" about a need that a company does settle. It is too careful, not too hopeful. Four of the rest are a "no" where "yes" was right, or a "no" beside a "nobody knows". One is "depends" where nobody knows, and the last three are the stopped run.
- **"Read it yourself" again counts as "yes".** Of the 42 needs rightly found to be met, 11 said "yes" and 31 showed the sentence.
- **What this doesn't show:** how good the live site is, because its model is larger. Only 5 of the 30 cases have an amount that is enough in another unit, so it is a small test of that. And the fault in the key, described above, was found while counting these results. We looked at counts and yes-or-no checks, not at the cases. Without the correction, the scores are 73, 85 and 64.
- **The same fault in the key, found on 30 December.** Case 21 adds two amounts that may be one. Our agents said "yes" to it in both runs, so by today's rule (FR-98) they had 2 false ones here.

## The rules of 1 January 2027, on the same cases

On 1 January we changed rules in code to get more needs right. Code now uses what a company publishes when its assistant says "I don't know" (FR-108), and "yes" became a little easier to prove (FR-96). We chose the changes by reading the misses of `sealed-1`, so that set can't show any more whether they help. `sealed-2` can: still nobody has read it, and we looked at counts only.

| What was scored                                                          | Before          | After     | False "yes" after | The one model that reads everything |
| ------------------------------------------------------------------------ | --------------- | --------- | ----------------- | ----------------------------------- |
| `sealed-1`, saved runs through the rules again, **tuned on these cases** | 87 of 104       | 94 of 104 | 0                 | 95 of 104                           |
| `sealed-2`, saved runs through the rules again                           | 75 of 104       | 78 of 104 | 0                 | 91 of 104                           |
| `sealed-2`, **a new run**, once, on Gemma 4 12B on our own computer      | 37 and 40 of 52 | 37 of 52  | 0                 | 45 and 46 of 52                     |

- **On cases that we didn't tune for, our agents aren't more accurate than before.** The new run has as many right as the first of the two earlier ones, and fewer than the second. One model that reads everything is still better.
- **What did hold:** no false "yes", all 30 runs finished, and the right second company in 16 of 16.
- **Where it still loses points:** in 11 of the 15 misses, the page says that it depends where a company does settle the need. The code used a published fact for only 2 needs.
- **A clear "yes" is still rare there.** The new run gave 1, for 26 needs that a company does meet. On the saved runs it is 12 of 46 for `sealed-1`, up from 6, and 5 of 52 for `sealed-2`, as before.
- **"Before"** in the first two rows is the same saved runs with the rules of that morning. They are lower than the published 90 and 77, because rules since then refuse more.
- **A first try of the new run doesn't count.** It stopped after 10 cases, because our own limit of 25 seconds was too short for this slow model. We gave trials a longer one and started from the first case. In between, we also fixed small things in the rules, such as reading "between 08:00 and 18:00". None came from the results of that try.

The new run is in `sealed-2/runs/agents-computer-1-january.json`.

## Practice results, 27 and 28 December 2026

| Design                                  | Right status | False "yes" | Finished | Seconds (median) | Units (mean) |
| --------------------------------------- | ------------ | ----------- | -------- | ---------------- | ------------ |
| Fallback's agents, 28 December          | 16 of 20     | 0           | 11 of 12 | 25               | 79           |
| Fallback's agents, 27 December          | 20 of 20     | 0           | 12 of 12 | 21               | 109          |
| One model reads all the facts           | 19 of 20     | 0           | 12 of 12 | 4                | 9            |
| The note goes straight to every company | 13 of 20     | 0           | 11 of 12 | 8                | 16           |

**The newer run is the one that counts, and it is worse.** In between, a "yes" became harder to give, and the page began to answer the last two model calls itself, which is why the cost fell. Of the four needs lost, three belong to one challenge that hit the 90-second limit while four ran at once. In the fourth, a company's assistant contradicted itself, and the page said "depends" where "no" was right.

**How "Read it yourself" is counted.** Since 28 December, the page says that instead of "yes" when code can't check a company's sentence. The scorer counts it as a "yes", so it can be a false one too.

**This isn't the comparison yet.** These cases were used for tuning, and our agents got more of it. `runs/` has the last run of each design, and ours of 27 December. All the tries, in order:

| Design                                  | Right status of 20, try by try | What changed in between                                                                                                                                                                                          |
| --------------------------------------- | ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Fallback's agents                       | 13, 16, 19, 20, 20, 16         | Three rounds of new rules in `needs.js` and `challenge.js`, and one line in the kit's instructions. The fifth run is after the rules for a failed company that a reply names, the sixth after the stricter "yes" |
| One model reads all the facts           | 14 with one false "yes", 19    | One better prompt                                                                                                                                                                                                |
| The note goes straight to every company | 11, 9, 13                      | The line in the kit's instructions, then the same better prompt                                                                                                                                                  |

## The stand-in model, 28 December 2026

GLM 4.7 Flash was the only stand-in for Gemma that day. Since 30 December it comes last, after the two providers [below](#backup-providers-30-december-2026). These are the 12 practice cases on it alone.

| Design                        | Right status | False "yes" | Finished | Seconds (median) | Units (mean) |
| ----------------------------- | ------------ | ----------- | -------- | ---------------- | ------------ |
| Fallback's agents             | 7 of 20      | 0           | 12 of 12 | 19               | 78           |
| One model reads all the facts | 13 of 20     | 0           | 11 of 12 | 5                | 16           |

**It is safe but not useful enough.** It never gave a false "yes", and it says "it depends" where a company did give a clear answer. In 3 of 8 runs it didn't ask the company behind the supplier. So a challenge on the stand-in model tells a visitor much less than one on Gemma. The third design isn't in the table, because the day's free units ran out during its run.

## Backup providers, 30 December 2026

We needed other free providers for when Cloudflare's AI fails or runs out. Each got the same real challenge five times, and Vaaya eight: a drill with Quillping as the backup, and a note that asks for 60,000 codes an hour and to be switched on while Cloud X is down. They ran on a copy of the site as it was that day. Every run is in `providers-2026-12-30/`.

| Provider   | Model                            | Finished | A need "not worked out" | Asked the company behind | Seconds  | Tries refused |
| ---------- | -------------------------------- | -------- | ----------------------- | ------------------------ | -------- | ------------- |
| Vaaya      | `google/gemma-4-26b-a4b-it:free` | 5 of 8   | 0 of 5                  | 5 of 5                   | 20 to 28 | 3             |
| Groq       | `qwen/qwen3.8-27b`               | 5 of 5   | 0 of 5                  | 3 of 5                   | 14 to 52 | 11            |
| Groq       | `openai/gpt-oss-120b`            | 5 of 5   | 4 of 5                  | 5 of 5                   | 5 to 40  | 13            |
| Google     | `gemma-4-26b-a4b-it`             | 1 of 5   | 0 of 1                  | 1 of 1                   | 55       | 33            |
| OpenRouter | `google/gemma-4-26b-a4b-it:free` | 0 of 5   | –                       | –                        | –        | 28            |

The columns after "Finished" count only the runs that finished, except the last one, which counts all.

- **We chose Vaaya, then Qwen at Groq.** Vaaya runs the live site's own model. No run on any provider gave a "yes", and none should have: the amount is too large, and Quillping switches on by phone in working hours only.
- **Vaaya's three failures were our mistake.** We started those runs too close together and passed its limit of 30 requests a minute. Then we ran them again, further apart. The proxy now starts no more than three a minute there.
- **Google and OpenRouter were busy, not down.** They ran at the same time. OpenRouter's free Gemma [has one provider behind it](https://openrouter.ai/google/gemma-4-26b-a4b-it:free), Google AI Studio, so they were never two separate backups. Google's fifth run also lost its connection.
- **The larger model did worse here.** GPT-OSS 120B is the larger model of QR-05. It finished each time, but left needs "not worked out" in 4 of 5 runs. We tuned our instructions on Gemma, so this isn't a fair ranking of the models. The small model of QR-05, of about 4B, hasn't run.
- **What this doesn't show:** which one is more accurate. It is one note, five times, with no key to score against.

The two `capacity-fix` files are five more runs, with 25,000 codes an hour, from the day we changed how two amounts are added (FR-98). They played no part in the choice.

## Practice with mixed units, 28 December 2026

The 12 cases in `practice-mixed/`, once, on **Gemma 4 12B on our own computer**, not on the live model.

| Design            | Right status | False "yes" | Finished | Seconds (median) |
| ----------------- | ------------ | ----------- | -------- | ---------------- |
| Fallback's agents | 16 of 20     | 0           | 11 of 12 | 67               |

This run found two faults in our rules. "Once our air carrier's desk is open" didn't hand the need over, as "if" does. And 300 pallets a day got a "no" from "up to 17 an hour", which is 408 a day. Both were fixed after it, and the set hasn't run again. The rules alone, with a model that never misreads, now get 2,392 of 2,400 made-up needs right with no false "yes" (`tests/phase-9/perfect-reader.test.js`).

## Facts given only on request, 27 December 2026

The 3 cases in `on-request/`, twice each, 8 needs in all. Run them with `node trials/run.js on-request agents --times 2`.

| Design                                  | Right status | False "yes" | Finished | Seconds (median) | Units (mean) |
| --------------------------------------- | ------------ | ----------- | -------- | ---------------- | ------------ |
| Fallback's agents                       | 8 of 8       | 0           | 6 of 6   | 19               | 96           |
| One model reads all the published facts | 2 of 8       | 0           | 6 of 6   | 11               | 7            |
| The note goes straight to every company | 8 of 8       | 0           | 6 of 6   | 8                | 13           |

- **Asking reaches what reading can't.** That is so by construction: the deciding facts aren't published. The one model was right to say "nobody knows".
- **Our agents did no better than sending the note to everyone,** and cost about seven times as much. What they add here isn't accuracy: the user approves each question, and a company behind the supplier is asked only when the reply depends on it, without the user's whole note.
- **The tries.** Our agents had 7 of 8 at first, because the model cut "within an hour" away from what it was about. Code now keeps the two together, so these cases were used for tuning. The third design had 5 of 8 twice and 7 of 8 once, only because calls broke off on our side. Broken calls are now made again, for both simpler designs.

## What this already shows

When every fact is public, one model that reads them all is at least as good, and much faster and cheaper. On a smaller model it is better. **We don't claim that several agents are more accurate.** What they do is ask. A company answers from its own site, after the visitor's approval, and can say what it hasn't published. In `on-request/` that made the difference, though sending the note to everyone did as well there. Against that design, ours got more needs right in both sealed sets, 90 to 80 and 77 to 70, but the second gap is small enough to be chance.
