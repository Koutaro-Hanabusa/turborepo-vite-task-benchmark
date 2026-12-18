import { renderDashboard } from "@benchmark/ui";

import { exampleMetrics } from "./data";
import "./styles.css";

export function createAppMarkup(): string {
  return renderDashboard({
    heading: "local cache benchmark",
    metrics: exampleMetrics,
  });
}

const app = document.querySelector<HTMLDivElement>("#app");
if (app) app.innerHTML = createAppMarkup();
