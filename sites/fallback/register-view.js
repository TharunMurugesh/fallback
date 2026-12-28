// The form where a bank compares two contracts from its own register of information (FR-94). It reads the rows as
// they are pasted. Nothing in it is sent, kept or shown to an AI model, and closing it forgets everything.

import { compareContracts, directProvider, readRegister } from "./core/register.js";
import { el } from "./dom.js";
import { SAMPLE_CHAINS, SAMPLE_PROVIDERS } from "./register-sample.js";
import { list } from "./words.js";

const MOST_PROBLEMS = 8;

export function openRegister() {
  const box = (id) =>
    el("textarea", { class: "tm-input", id, rows: 5, spellcheck: "false", autocomplete: "off", wrap: "off" });
  const [chains, providers] = [box("register-chains"), box("register-providers")];
  const select = (id) => el("select", { class: "tm-input", id });
  const [main, backup] = [select("register-main"), select("register-backup")];
  const pair = el("div", { class: "pair", hidden: "hidden" }, [
    el("label", { class: "tm-field" }, ["Main supplier's contract", main]),
    el("label", { class: "tm-field" }, ["Backup's contract", backup]),
  ]);
  const status = el("p", { class: "tm-body", id: "register-status", role: "status" });
  const result = el("div", { class: "register-result", id: "register-result" });

  const compare = () => {
    const register = readRegister(chains.value, providers.value);
    const { contracts } = register;
    offer(main, register, 0);
    offer(backup, register, 1);
    pair.hidden = contracts.length < 2;
    status.textContent = statusText(register, chains.value.trim() === "");
    result.replaceChildren(
      ...(pair.hidden ? [] : resultOf(register, main.value, backup.value)),
      ...problemsIn(register.problems),
    );
  };
  for (const input of [chains, providers, main, backup]) input.addEventListener("input", compare);

  const sample = () => {
    [chains.value, providers.value] = [SAMPLE_CHAINS, SAMPLE_PROVIDERS];
    compare();
    result.scrollIntoView({ block: "nearest" });
  };
  const button = (text, id, onclick) =>
    el("button", { class: "tm-button tm-button-quiet", type: "button", id, onclick }, text);
  const dialog = el(
    "dialog",
    { class: "tm-dialog tm-glass reading", id: "register", "aria-labelledby": "register-title" },
    [
      el("div", { class: "reading-form" }, [
        el("header", {}, [
          el("h2", { class: "tm-title", id: "register-title", tabindex: -1 }, "Compare two contracts in your register"),
          el(
            "p",
            { class: "tm-body" },
            "For banks and others in the EU that keep a register of information under DORA. This page reads the rows itself: no AI, and nothing is sent or kept.",
          ),
        ]),
        el("div", { class: "reading-fields", tabindex: -1 }, [
          el("label", { class: "tm-field" }, ["Who is behind each contract: rows of template B_05.02", chains]),
          el("label", { class: "tm-field" }, [
            "Names and owners: rows of template B_05.01, if you have them",
            providers,
          ]),
          el(
            "p",
            { class: "tm-body" },
            "Copy the rows from your spreadsheet, with the row of column codes above them, such as c0010. Without that row, copy every column.",
          ),
          pair,
          status,
          result,
        ]),
        el("div", { class: "actions" }, [
          button("Try a made-up register", "register-sample", sample),
          button("Close", "register-close", () => dialog.close()),
        ]),
      ]),
    ],
  );
  dialog.addEventListener("close", () => dialog.remove(), { once: true });
  document.body.append(dialog);
  dialog.showModal();
}

/** Fills a list with the contracts, and keeps the choice when it is still there. */
function offer(select, { contracts, companies }, first) {
  const chosen = select.value;
  const nameOf = (contract) => companies.get(directProvider(contract))?.name ?? directProvider(contract);
  select.replaceChildren(
    ...contracts.map((contract) => el("option", { value: contract.ref }, `${contract.ref}: ${nameOf(contract)}`)),
  );
  const isThere = contracts.some(({ ref }) => ref === chosen);
  select.value = isThere ? chosen : (contracts[first]?.ref ?? "");
}

function statusText({ contracts, wrong }, isEmpty) {
  if (wrong.length > 0) return wrong.join(" ");
  if (isEmpty) return "";
  if (contracts.length === 0) return "No contract could be read in those rows.";
  if (contracts.length === 1)
    return `Only one contract is in those rows: ${contracts[0].ref}. Add the other supplier's.`;
  return `${contracts.length} contracts read. Choose the two to compare.`;
}

function resultOf(register, mainRef, backupRef) {
  if (mainRef === backupRef) return [el("p", { class: "tm-title" }, "Choose two different contracts.")];
  const { shared, groups, alone } = compareContracts(register, mainRef, backupRef);
  const nameOf = (code) => register.companies.get(code)?.name ?? code;
  const place = (links) => {
    if (links.some(({ rank }) => rank === 1)) return "is the supplier itself";
    const whom = links.map(({ worksFor }) => (worksFor ? nameOf(worksFor) : "a company that isn't named"));
    return `works for ${list([...new Set(whom)])}`;
  };
  const row = (name, tag, text) =>
    el("li", {}, [
      el("div", { class: "company" }, [
        el("strong", {}, [el("bdi", {}, name)]),
        el("span", { class: "tm-tag", "data-state": "bad" }, tag),
      ]),
      el("p", { class: "tm-body" }, text),
    ]);
  const rows = [
    ...shared.map((one) =>
      row(
        nameOf(one.code),
        "Behind both",
        `Under the main contract it ${place(one.main)}. Under the backup's it ${place(one.backup)}.`,
      ),
    ),
    ...groups.map(({ parent, main, backup }) =>
      row(
        nameOf(parent),
        "Same owner on both sides",
        `It owns ${list(main.map(nameOf))} under the main contract, and ${list(backup.map(nameOf))} under the backup's.`,
      ),
    ),
  ];
  const names = [...shared.map(({ code }) => nameOf(code)), ...groups.map(({ parent }) => nameOf(parent))];
  return [
    el("h3", { class: "tm-title" }, headlineOf(shared.length, groups.length)),
    ...(rows.length > 0
      ? [
          el("ul", { class: "rows" }, rows),
          el(
            "p",
            { class: "tm-body" },
            `Ask both suppliers what happens to them if ${names.join(" or ")} fails, and how soon they would be back. They may have a way around it.`,
          ),
        ]
      : []),
    ...alone.map((ref) =>
      el("p", { class: "tm-body" }, `${ref} has no subcontractor in these rows, so this can't say much about it.`),
    ),
    el(
      "p",
      { class: "tm-body limits" },
      "A company that isn't in these rows may still be behind both. This is no verdict, and no proof that you meet a rule.",
    ),
  ];
}

function headlineOf(shared, groups) {
  if (shared > 0)
    return shared === 1 ? "One company is behind both suppliers" : `${shared} companies are behind both suppliers`;
  if (groups > 0) return "No company is behind both, but two have the same owner";
  return "These rows show nothing that is behind both";
}

/** Every row that wasn't clear, so that none is left out in silence. */
function problemsIn(problems) {
  if (problems.length === 0) return [];
  const text = ({ template, line, text: what, isCounted }) =>
    `${template}, line ${line}: ${what} ${isCounted ? "It was still counted." : "It was left out."}`;
  const more = problems.length - MOST_PROBLEMS;
  return [
    el("h3", { class: "tm-label" }, "Rows to check"),
    el("ul", { class: "tm-body points", id: "register-problems" }, [
      ...problems.slice(0, MOST_PROBLEMS).map((problem) => el("li", {}, text(problem))),
      ...(more > 0 ? [el("li", {}, `And ${more} more.`)] : []),
    ]),
  ];
}
