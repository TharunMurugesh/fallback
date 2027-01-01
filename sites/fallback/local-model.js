// @ts-check

import { companyId } from "./core/host.js";

const GUIDE = "https://github.com/TharunMurugesh/fallback#use-a-model-on-your-own-computer";

/** @param {string} address */
export function whyOutOfReach(address) {
  const typed = address.trim();
  if (typed === "") return "";
  const url = URL.parse(typed.includes("://") ? typed : `http://${typed}`);
  if (!url) return "This isn't a web address. Check the Provider URL.";
  if (companyId(url.hostname) === null) {
    return "This site can't reach a model on your own computer or network, so nothing was sent. A copy of Fallback that runs on your computer can.";
  }
  if (url.protocol !== "https:") {
    return "This site can only reach a model whose address starts with https://, so nothing was sent.";
  }
  return "";
}

/**
 * @param {HTMLElement} form
 * @param {HTMLElement} line
 * @param {boolean} [isLive]
 */
export function watchModelAddress(form, line, isLive = new URL(form.baseURI).protocol === "https:") {
  if (!isLive) return;
  const check = () => {
    const field = /** @type {HTMLInputElement | null} */ (form.querySelector("#ns-router"));
    const problem = whyOutOfReach(field?.value ?? "");
    line.replaceChildren(problem);
    if (problem.includes("A copy")) {
      const link = form.ownerDocument.createElement("a");
      Object.assign(link, { href: GUIDE, className: "text-link", textContent: "How to run one" });
      line.append(" ", link, ".");
    }
    line.hidden = problem === "";
    return problem;
  };
  form.addEventListener("input", check);
  form.addEventListener(
    "click",
    (event) => {
      const button = /** @type {Element} */ (event.target).closest("#ns-apply, #ns-save-profile");
      if (button && check()) event.stopImmediatePropagation();
    },
    { capture: true },
  );
}
