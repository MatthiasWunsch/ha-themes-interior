// Loads the self-hosted variable fonts for the Interior themes.
// Files: /config/www/fonts/*.woff2  (served as /local/fonts/…)
// Fonts are only downloaded once text actually uses them.
(() => {
  if (document.getElementById("interior-fonts")) return;
  const style = document.createElement("style");
  style.id = "interior-fonts";
  style.textContent = `
    @font-face {
      font-family: "Geist";
      font-style: normal;
      font-weight: 100 900;
      font-display: swap;
      src: url("/local/fonts/geist-latin-wght-normal.woff2") format("woff2");
    }
    @font-face {
      font-family: "Manrope";
      font-style: normal;
      font-weight: 200 800;
      font-display: swap;
      src: url("/local/fonts/manrope-latin-wght-normal.woff2") format("woff2");
    }
    @font-face {
      font-family: "Inter";
      font-style: normal;
      font-weight: 100 900;
      font-display: swap;
      src: url("/local/fonts/inter-latin-wght-normal.woff2") format("woff2");
    }
  `;
  document.head.appendChild(style);
})();
