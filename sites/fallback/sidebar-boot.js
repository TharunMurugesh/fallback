try {
  const saved = localStorage.getItem("sidebar");
  const isRoomy = innerWidth >= 1100;
  document.documentElement.dataset.sidebar = saved === "open" || (saved !== "closed" && isRoomy) ? "open" : "closed";
} catch {}
