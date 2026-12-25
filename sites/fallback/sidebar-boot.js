// Sets the side bar before the page paints, so a closed one never flashes open. A saved choice wins.
// It is a plain blocking script in <head>, because a module runs after the first paint.
try {
  const saved = localStorage.getItem("sidebar");
  const isRoomy = innerWidth >= 1100;
  document.documentElement.dataset.sidebar = saved === "open" || (saved !== "closed" && isRoomy) ? "open" : "closed";
} catch {
  // Storage is blocked. The side bar starts open.
}
