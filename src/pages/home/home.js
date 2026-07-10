import "./home.css";
import homeHtml from "./home.html?raw";
import { isAuthenticated } from "../../lib/session.js";
import { navigate } from "../../lib/router.js";

export async function render(container) {
  // Signed-in users go straight to their dashboard.
  if (isAuthenticated()) {
    navigate("/dashboard", true);
    return;
  }
  container.innerHTML = homeHtml;
}
