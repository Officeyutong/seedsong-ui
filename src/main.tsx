import "./polyfills";

// Shared production chunks can evaluate CCC's stream dependencies before the
// entry module body. Start loading the application only after globals exist.
void import("./bootstrap").catch((error) => {
    console.error("Seedsong failed to start", error);
    const root = document.getElementById("root");
    if (root) {
        root.textContent = "Seedsong could not start. Check your connection and reload the page.";
        root.setAttribute("role", "alert");
    }
});
