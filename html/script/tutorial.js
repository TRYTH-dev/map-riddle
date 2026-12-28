(function () {
  const pages = document.getElementById("pages");
  const dots = document.getElementById("dots");
  const skip = document.getElementById("skip");
  const advance = document.getElementById("advance");
  let index = 0;
  let finishing = false;

  function finish() {
    if (finishing) return;
    finishing = true;
    const params = new URLSearchParams(location.search);
    const replay = params.get("replay") === "1";
    if (!replay) {
      try {
        localStorage.setItem("kankore_tutorial_seen_v1", "1");
      } catch (_) {}
    }

    const next = params.get("next");
    if (next && next.startsWith("/") && !next.startsWith("//") && !next.includes("\\")) {
      const target = new URL(next, location.origin);
      if (target.origin === location.origin && target.pathname !== "/tutorial.html") {
        location.replace(next);
        return;
      }
    }
    if (replay && history.length > 1) history.back();
    else location.replace("map.html");
  }

  const indicators = Array.from(pages.children, () => {
    const dot = document.createElement("span");
    dots.appendChild(dot);
    return dot;
  });

  function update() {
    index = Math.round(pages.scrollLeft / pages.clientWidth);
    const last = index === indicators.length - 1;
    indicators.forEach((dot, i) => dot.classList.toggle("active", i === index));
    skip.style.visibility = last ? "hidden" : "";
    advance.children[0].hidden = last;
    advance.children[1].hidden = !last;
  }

  pages.addEventListener("scroll", update);
  skip.addEventListener("click", finish);
  advance.addEventListener("click", () => {
    if (index === indicators.length - 1) finish();
    else pages.scrollTo({ left: (index + 1) * pages.clientWidth, behavior: "smooth" });
  });
  update();
})();
