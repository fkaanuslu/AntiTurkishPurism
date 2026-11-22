// frame.html?mode=shot&title=...&sub=...&page=raw/x.png&popup=raw/y.png&url=...
(() => {
  const q = new URLSearchParams(location.search);
  const mode = q.get("mode") || "shot";
  const root = document.getElementById("root");
  const esc = (s) => String(s || "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  // Başlıkta *vurgu* yıldızlarla işaretlenir.
  const title = esc(q.get("title")).replace(/\*([^*]+)\*/g, "<em>$1</em>");
  const sub = esc(q.get("sub"));
  if (mode === "small" || mode === "marquee") {
    root.className = "tile " + mode;
    root.innerHTML = mode === "small"
      ? `<img src="../../extension/assets/poster.webp" alt="">`
      : `<img src="../../extension/assets/poster.webp" alt=""><div><h1>${title}</h1><p>${sub}</p></div>`;
    return;
  }
  const popup = q.get("popup") ? `<img class="popup" src="${esc(q.get("popup"))}" alt="">` : "";
  root.className = "shot";
  root.innerHTML = `
    <div class="copy">
      <img class="logo" src="../../files/icon-art-128.png" alt="">
      <h1>${title}</h1>
      <p>${sub}</p>
    </div>
    <div class="window">
      <div class="bar"><i></i><i></i><i></i><span class="url">${esc(q.get("url") || "dildefteri.example/kusaklar-arasindaki-kopru")}</span><span class="ext" style="background-image:url(../../extension/icons/icon32.png)"></span></div>
      <img class="page" src="${esc(q.get("page"))}" alt="">
      ${popup}
    </div>`;
})();
