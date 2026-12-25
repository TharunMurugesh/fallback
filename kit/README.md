# Answer drills on your own site

A drill asks one question: "If this company fails for this long, do you still work?" This kit lets your site answer it. You write down what you know in one file, `facts.json`. You don't change any code.

You need [Node.js 26](https://nodejs.org), a copy of this repository, and somewhere to put static files.

## 1. Write your facts

Copy [facts.example.json](facts.example.json) to a new file, such as `my-facts.json`, and change every line in it.

| Field         | What to write                                                                                                                                                    |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `service`     | What you sell, in a few words                                                                                                                                    |
| `plan`        | The plan these answers cover. `"All"` covers every plan                                                                                                          |
| `hosting`     | `"own"` if it runs on your own servers. `"listed"` if the company it runs on is in `needs`                                                                       |
| `basis`       | `{ "type": "statement" }`, or `{ "type": "test", "tested_on": "2026-11-20" }` if you tried it for real                                                           |
| `reviewed_on` | The day a person last checked these answers. After a year they stop counting                                                                                     |
| `needs`       | Every outside company your service can't run without. Companies that can stand in for each other go in one `any_of`, with `switch_minutes` for how long it takes |
| `answers`     | One entry for each company you have an answer about, by its web address                                                                                          |
| `agent_facts` | Optional. Short facts your assistant may tell people, one in each line                                                                                           |

Each answer is one of these:

| Write                                                | When                                                       |
| ---------------------------------------------------- | ---------------------------------------------------------- |
| `{ "answer": "works" }`                              | You keep working                                           |
| `{ "answer": "stops" }`                              | You stop, and can't say for how long                       |
| `{ "answer": "recovers", "restart_minutes": 10 }`    | You stop, and are back 10 minutes after the failure ends   |
| `{ "answer": "recovers", "back_after_minutes": 45 }` | You stop, and are back 45 minutes after the failure starts |
| `{ "answer": "unknown" }`                            | You don't know                                             |
| `{ "answer": "declined" }`                           | You won't say                                              |

Any company you leave out gets "doesn't know". Nothing is ever guessed as "works".

**Everything in this file is public.** Write what you would put in a contract. Leave out spare capacity, customer names and security details.

## 2. Build your site

In the repository's folder:

```sh
npm ci
npm run supplier -- "Your company" my-facts.json my-site
```

It checks every answer with the same code Fallback uses, and shows what you would say to each failure. If an answer can't be used, it says why and builds nothing.

## 3. Put it online

Upload the folder `my-site` to any static host, at the root of its web address and over `https`. The site must send the headers in its `_headers` file. Cloudflare Pages and Netlify do that by themselves.

To change an answer later, edit your facts, build into a new folder and upload again.

## What you get

- **Exact answers**, from `bridge/`. No AI model is involved, so the same question always gets the same answer.
- **An assistant** on your page, which knows only your facts. Visitors use their own key with it, unless you pay for a model.
