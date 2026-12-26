import { initSection } from "../../../common/reveal.js";
import { initAccordions } from "../../../common/accordion.js";
export default function init() {
  const section = document.getElementById("stories");
  if (!section) return;
  const reports = [...section.querySelectorAll(".activity-story[data-report-date]")];
  const latest = reports.reduce((newest, report) =>
    !newest || report.dataset.reportDate > newest.dataset.reportDate ? report : newest, null);
  reports.forEach((report) => {
    report.querySelector("[data-report-toggle]")?.setAttribute("aria-expanded", String(report === latest));
  });
  initAccordions(section, "[data-report-toggle]");

  // Existing HOME and shared article links open the corresponding report.
  const openLinkedReport = () => {
    let id;
    try { id = decodeURIComponent(location.hash.slice(1)); } catch { return; }
    if (!id) return;
    const report = document.getElementById(id)?.closest(".activity-story");
    if (!report || !section.contains(report)) return;
    const toggle = report.querySelector("[data-report-toggle]");
    if (toggle?.getAttribute("aria-expanded") === "false") toggle.click();
  };
  openLinkedReport();
  addEventListener("hashchange", openLinkedReport);
  initSection("stories");
}
