// Sets the theme before the page paints, so dark mode never flashes light.
// Load it as a plain blocking script in <head>: a module or deferred script runs after the first paint.
try {
    var theme = localStorage.getItem("theme");
    if (theme !== "light" && theme !== "dark") {
        theme = matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    }
    document.documentElement.dataset.theme = theme;
} catch (error) {
    // Storage blocked (private mode, strict settings): tm-theme.js follows the system setting instead.
}
