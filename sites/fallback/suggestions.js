// Where the assistant's suggestions reach the page. The page says what happens with one, and the agents'
// action calls it. Both import this one file, so they share it.

let handle = () => ({
  status: "not shown",
  tell_the_visitor: "I can't suggest a drill right now. You can set one up yourself on the Drill tab.",
});

/** @param {(request: import("./proposal.js").Request) => object} handler Gives the assistant its answer at once. */
export function onSuggestion(handler) {
  handle = handler;
}

export function suggestDrill(request) {
  return handle(request);
}
