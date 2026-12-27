# Trial cases

These cases measure whether Fallback's agents tell a visitor the truth about what a backup can do for them (QR-06 to QR-08 in the [requirements](../docs/requirements.md)).

| Folder      | What it is                                                                                               |
| ----------- | -------------------------------------------------------------------------------------------------------- |
| `practice/` | 12 cases. Anyone may read them, and the agents' instructions may be tuned on them                        |
| `sealed-1/` | 30 cases, written before the instructions changed. **Don't read them while you change the instructions** |

Each case has a visitor's note, a backup supplier, one to three companies behind it with their published facts, and a key: for each need, "yes", "no", "depends" or "nobody knows", and the company whose words settle it.

**How they were written.** `write-cases.js` draws companies, amounts, days and terms from a seed, and works out the key from the same numbers. Then a model that Fallback doesn't ship rewords every sentence. Code keeps a new sentence only if it has the same numbers, days, times and conditions, and still says no where the old one did. Nobody read the sealed set. Its checksum is in `SHA256`, and a test compares the two.

**What they can't show.** The rules in `needs.js` were tried on the practice cases and on fresh sets from this same generator, so the sealed cases test the model's reading more than those rules. We wrote the generator, so we know which kinds of need exist, though not which ones a case has. All the facts are short and clear, which real companies' facts may not be. And the notes are in English.
