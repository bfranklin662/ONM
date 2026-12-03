import { tournamentUrl } from "./tournament-store.mjs?v=20261203-knockout-queues";

const params = new URLSearchParams(location.search);
const id = params.get("tournament");
const back = document.getElementById("tournamentSettingsBack");

if (id && back) {
  back.href = tournamentUrl(id, params.get("test") === "1", params.get("tab"));
  back.textContent = "← Back to tournament";
  back.hidden = false;
}
