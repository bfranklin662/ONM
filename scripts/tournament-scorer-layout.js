(() => {
  if (new URLSearchParams(location.search).get("mode") !== "tournament") return;
  document.body.classList.add("tournament-scorer");

  function fitTournamentScorer() {
    const viewport = window.visualViewport;
    const width = viewport?.width ?? window.innerWidth;
    const height = viewport?.height ?? window.innerHeight;
    const scale = Math.min(1, width / 320, height / 560);
    const style = document.body.style;
    style.setProperty("--tournament-fit-width", `${width / scale}px`);
    style.setProperty("--tournament-fit-height", `${height / scale}px`);
    style.setProperty("--tournament-fit-scale", scale);
    style.setProperty("--tournament-fit-left", `${viewport?.offsetLeft ?? 0}px`);
    style.setProperty("--tournament-fit-top", `${viewport?.offsetTop ?? 0}px`);
  }

  fitTournamentScorer();
  window.addEventListener("resize", fitTournamentScorer);
  window.visualViewport?.addEventListener("resize", fitTournamentScorer);
  window.visualViewport?.addEventListener("scroll", fitTournamentScorer);
})();
