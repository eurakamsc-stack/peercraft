// PeerCraft's own social pages, shown as icons in the footer of every page. Change an address here only.
(function () {
  var PAGES = [
    ["X", "https://x.com/peercraftca", '<path fill="currentColor" d="M18.24 2.25h3.31l-7.23 8.26 8.5 11.24h-6.66l-5.21-6.82-5.97 6.82H1.68l7.73-8.84L1.25 2.25h6.83l4.71 6.23zm-1.16 17.52h1.83L7.08 4.13H5.12z"/>'],
    ["Facebook", "https://www.facebook.com/profile.php?id=61597935656841", '<path fill="currentColor" d="M13.6 22v-8.2h2.75l.42-3.2H13.6V8.56c0-.92.26-1.55 1.58-1.55h1.69V4.15A22.6 22.6 0 0 0 14.4 4c-2.44 0-4.11 1.49-4.11 4.22v2.38H7.53v3.2h2.76V22z"/>'],
    ["Instagram", "https://www.instagram.com/peercraft.shop/", '<g fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="5.2"/><circle cx="12" cy="12" r="4.2"/></g><circle cx="17.3" cy="6.7" r="1.3" fill="currentColor"/>'],
  ];
  var bar = document.querySelector("footer .foot, footer .fbar .w");
  if (!bar || document.querySelector(".pcsoc")) return;
  var css = document.createElement("style");
  css.textContent = ".pcsoc{display:flex;gap:10px;flex-basis:100%;margin:0 0 6px;padding:0;list-style:none}" +
    "footer .pcsoc a{display:grid;place-items:center;width:44px;height:44px;border-radius:50%;border:1px solid currentColor;color:#e9e4dc;text-decoration:none;transition:background .15s,color .15s,border-color .15s}" +
    "footer .pcsoc a:hover{background:#ff5b1f;border-color:#ff5b1f;color:#141414}" +
    "footer .pcsoc a:focus-visible{outline:3px solid #ffb38f;outline-offset:3px}.pcsoc svg{width:20px;height:20px;display:block}";
  document.head.appendChild(css);
  var ul = document.createElement("ul");
  ul.className = "pcsoc";
  PAGES.forEach(function (p) {
    if (!p[1]) return;
    var li = document.createElement("li");
    li.innerHTML = '<a href="' + p[1] + '" target="_blank" rel="noopener me" aria-label="PeerCraft: ' + p[0] + '" title="' + p[0] + '"><svg viewBox="0 0 24 24" aria-hidden="true">' + p[2] + "</svg></a>";
    ul.appendChild(li);
  });
  bar.insertBefore(ul, bar.firstChild);
})();
