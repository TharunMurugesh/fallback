// @ts-check

const NOTHING = { next_step: "There is no pasted list. Answer only: Done." };
let desk = /** @type {{ text: string, companies: object[] } | null} */ (null);

/**
 * @param {string} text
 * @returns {() => object[]}
 */
export function openListDesk(text) {
  const opened = { text, companies: [] };
  desk = opened;
  return () => {
    if (desk === opened) desk = null;
    return opened.companies;
  };
}

export const readPastedList = () =>
  desk
    ? { pasted_text: desk.text, next_step: "Call website_suggest_companies with the companies in pasted_text." }
    : NOTHING;

/** @param {{ companies: object[] }} request */
export function suggestCompanies({ companies }) {
  if (!desk) return NOTHING;
  desk.companies.push(...companies);
  return {
    noted: desk.companies.length,
    next_step:
      "If pasted_text has companies you haven't given yet, call this again with those. If not, answer only: Done.",
  };
}
