// The theme button. Works with any framework: it listens on the document, so a button that is rendered later works too.
// Any element with data-tm-theme-toggle switches the theme. A saved choice wins; without one the page follows the system.
// Charts and canvases can listen for "themechange" on the document to redraw.

const STORAGE_KEY = "theme";
const root = document.documentElement;
const systemDark = window.matchMedia("(prefers-color-scheme: dark)");

export const currentTheme = () => (root.dataset.theme === "dark" ? "dark" : "light");

function savedTheme() {
    try {
        const value = localStorage.getItem(STORAGE_KEY);
        return value === "light" || value === "dark" ? value : null;
    } catch {
        return null;   // storage blocked
    }
}

function applyTheme(theme) {
    root.dataset.theme = theme;
    // The browser's own bar takes the palette's page colour.
    const paper = getComputedStyle(root).getPropertyValue("--tm-paper").trim();
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", paper);
    document.dispatchEvent(new CustomEvent("themechange", { detail: { theme } }));
}

/** Switch with a circle centred on `origin`. Going light, the new view grows out of it; going dark, the old view shrinks back in. */
export function switchTheme(theme, origin) {
    try { localStorage.setItem(STORAGE_KEY, theme); } catch { /* storage blocked: the choice lasts until reload */ }
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!document.startViewTransition || reduceMotion || !origin) {
        applyTheme(theme);
        return;
    }
    const rect = origin.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));

    root.classList.add("tm-theme-switching");
    const transition = document.startViewTransition(() => applyTheme(theme));
    transition.ready.then(() => {
        const toDark = theme === "dark";
        const grow = [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`];
        const circle = root.animate({ clipPath: toDark ? grow.reverse() : grow }, {
            duration: 560,
            easing: "cubic-bezier(.65, 0, .35, 1)",
            fill: "forwards",   // keep the shrunk view hidden until the transition is torn down
            pseudoElement: toDark ? "::view-transition-old(root)" : "::view-transition-new(root)",
        });
        // A filled animation outlives its pseudo-element and would clip the next switch.
        transition.finished.finally(() => circle.cancel());
    }).catch(() => { /* the browser skipped the animation (hidden tab, second click): the theme has still changed */ });
    transition.finished.finally(() => root.classList.remove("tm-theme-switching"));
}

applyTheme(savedTheme() || (systemDark.matches ? "dark" : "light"));

document.addEventListener("click", (event) => {
    const button = event.target.closest?.("[data-tm-theme-toggle]");
    if (button) switchTheme(currentTheme() === "dark" ? "light" : "dark", button);
});

systemDark.addEventListener("change", (event) => {
    if (!savedTheme()) applyTheme(event.matches ? "dark" : "light");
});
