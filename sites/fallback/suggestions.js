let handle = () => ({
  status: "not shown",
  tell_the_visitor: "I can't suggest a drill right now. You can set one up yourself on the Drill tab.",
});

/** @param {(request: import("./proposal.js").Request) => object} handler */
export function onSuggestion(handler) {
  handle = handler;
}

export function suggestDrill(request) {
  return handle(request);
}
