// Makes the page's elements. Text from a company, an agent or the visitor goes through here, so it
// is only ever set as text, never as markup (QR-31).

const SVG = "http://www.w3.org/2000/svg";

/** Makes an element. Strings become text. `on…`, `checked` and `disabled` are set as properties. */
export function el(tag, attributes = {}, children = []) {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) {
    if (name.startsWith("on") || name === "checked" || name === "disabled") element[name] = value;
    else if (value !== "") element.setAttribute(name, String(value));
  }
  element.append(...[children].flat());
  return element;
}

/** Each verdict has its own shape, so it never rests on colour (QR-22). */
export function shape(verdict) {
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("class", "tm-icon shape");
  svg.setAttribute("aria-hidden", "true");
  const use = document.createElementNS(SVG, "use");
  use.setAttribute("href", `#shape-${verdict}`);
  svg.append(use);
  return svg;
}

/** The space that page.css leaves under what it scrolls to, in pixels. */
const EDGE = 20;

/** Whether the visitor is busy with the assistant. A new step elsewhere then mustn't take the focus. */
export const isInAssistant = () => Boolean(document.activeElement?.closest("#assistant-section"));

/**
 * Brings a new step to the visitor: the focus for the keyboard, and the page for the eye.
 * @param {Element} [buttons] What the step asks them to press. It comes into view too, if there is room.
 */
export function goTo(title, block, buttons = title) {
  if (isInAssistant()) return;
  // After a reload nobody has touched the page yet, and the browser would draw a ring around the title.
  if (navigator.userActivation?.hasBeenActive ?? true) title.focus({ preventScroll: true });
  const { top, bottom } = title.getBoundingClientRect();
  // On a very low screen the bar scrolls away, so it can end above the top of the window.
  const visibleFrom = Math.max(0, document.querySelector(".bar").getBoundingClientRect().bottom);
  const isInView = top > visibleFrom && bottom < innerHeight * 0.5;
  if (!isInView) block.scrollIntoView({ block: "start" });
  // A long text above the title can push the buttons off a small screen. The title still matters more.
  const height = buttons.getBoundingClientRect().bottom - title.getBoundingClientRect().top;
  const room = document.querySelector("#panel").getBoundingClientRect().bottom - visibleFrom;
  if (height < room - EDGE) buttons.scrollIntoView({ block: "nearest" });
}
