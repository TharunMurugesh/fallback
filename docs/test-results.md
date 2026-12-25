# Test results

One row for each run of a manual test in the [implementation plan](implementation-plan.md). The newest row for a test counts, so add new rows at the bottom. `npm run gate` reads this table. Automatic tests aren't listed here, because `npm test` shows their results.

- **Result** is `pass` or `fail`.
- **Notes** say what was seen: numbers, links or the reason it failed.

| Test | Result | Date | Notes |
|---|---|---|---|
| T0.4 | pass | 2026-12-25 | Web search, not a trademark register. No company found using Mottlecode, Brindletext, Quillping or Umberfell. Tolverne is a place in Cornwall and a closed UK company, not a telecom. Nearest: "Mottle", a chatbot product |
| T0.3 | pass | 2026-12-25 | All six sites open over https, each on its own pages.dev host, with the security policy sent and no console errors. Checked by script in Chrome 159 and Firefox 162 |
| T1.7 | pass | 2026-12-25 | All five live companies gave exact answers, in 5.7 s in Chrome 159 and 5.2 s in Firefox 162. Mottlecode and Tolverne: back after 250 min. Brindletext, Quillping and Umberfell: works. Checked by script |
| T3.7 | pass | 2026-12-25 | The organisers' check_site.mjs says "Result: PASS" for fallback-drill.pages.dev and quillping.pages.dev, live, with no key typed |
| T3.5 | fail | 2026-12-25 | Gemma, first version of the instructions: 2 of 5. In the other 3 it asked nobody, because it misread whether a challenge was running. Five earlier tries never reached a model, as the proxy was a minute old. Fixed: the page now writes the next step, both sides know the asker is a new standby customer, and our agents see what each company sells |
| T3.5 | pass | 2026-12-25 | Final version, live. Gemma: 5 of 5 finished and asked about the load, then asked the telecom, in 12 to 27 s and 8 model calls. Four summaries reach 30,000 an hour against 60,000. In the fifth, the telecom said "I don't know". GLM, on the version just before: 5 of 5 finished and asked about the load, but none asked the telecom, and some summaries had wrong numbers. Fine as a stand-in, not as the default. Run by script |
| T3.6 | pass | 2026-12-25 | From Cloudflare's usage figures: 6.4 units a call on Gemma, so about 51 a challenge, and about 36 on GLM. The limit is 330. A day's 10,000 units cover roughly 190 challenges |
| T5.9 | pass | 2026-12-25 | Live, Gemma, run by script (`npm run live`). 20 of 20 finished, in 13 to 35 s and 6 to 8 model calls. All 20 showed "Backup holds", which is right. 20 of 20 asked about the right gap, and 15 of 15 asked the second company. On the audit report, both companies said "I don't know", as they should. Weak spot: about the load, the telecom said "I don't know" in 1 of the 5 and gave a wrong number (10,000 more, not 20,000) in another. In 4 more load runs outside the 20 it said "I don't know" 3 times. Cause: our agent asks about "codes" and the telecom's facts said "texts". Fixed in the next row |
| T5.9 | pass | 2026-12-25 | The five load runs again, after the telecom's fact was made clearer: "A login code is one text", and "on top of what it sends now". 5 of 5 finished, showed "Backup holds", asked both companies and reached the right total, 30,000 an hour against 60,000. Before the fix, 4 of 9 did. About 59 units a challenge, so a day's 10,000 units cover roughly 165. The other 15 runs weren't repeated, because their facts didn't change |
| T7.6 | pass | 2026-12-25 | check_site.mjs says "Result: PASS" for all six live sites, and each one's own request got a real reply from Gemma, with no key typed |
