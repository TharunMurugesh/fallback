const SVG = "http://www.w3.org/2000/svg";

export function el(tag, attributes = {}, children = []) {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) {
    if (name.startsWith("on") || name === "checked" || name === "disabled") element[name] = value;
    else if (value !== "") element.setAttribute(name, String(value));
  }
  element.append(...[children].flat());
  return element;
}

export function shape(verdict) {
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("class", "tm-icon shape");
  svg.setAttribute("aria-hidden", "true");
  const use = document.createElementNS(SVG, "use");
  use.setAttribute("href", `#shape-${verdict}`);
  svg.append(use);
  return svg;
}

export const stepMark = (number, name) =>
  el("p", { class: "step-mark" }, [el("span", { class: "step-no" }, String(number)), ` ${name}`]);

const EDGE = 20;

export const isInAssistant = () => Boolean(document.activeElement?.closest("#assistant-section"));

/** @param {Element} [buttons] */
export function goTo(title, block, buttons = title) {
  if (isInAssistant()) return;
  if (navigator.userActivation?.hasBeenActive ?? true) title.focus({ preventScroll: true });
  const panel = document.querySelector("#panel");
  const from = panel.scrollTop;
  const { top, bottom } = title.getBoundingClientRect();
  const visibleFrom = Math.max(0, document.querySelector(".bar").getBoundingClientRect().bottom);
  const isInView = top > visibleFrom && bottom < innerHeight * 0.5;
  if (!isInView) block.scrollIntoView({ block: "start", behavior: "instant" });
  const height = buttons.getBoundingClientRect().bottom - title.getBoundingClientRect().top;
  const room = panel.getBoundingClientRect().bottom - visibleFrom;
  if (height < room - EDGE) buttons.scrollIntoView({ block: "nearest", behavior: "instant" });
  const to = panel.scrollTop;
  if (to === from) return;
  panel.scrollTo({ top: from, behavior: "instant" });
  panel.scrollTo({ top: to });
}
