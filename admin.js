const base = (window.INVITATION_CONFIG?.apiBase || "").replace(/\/$/, "");
let token = "";
let submissions = [];
const status = document.getElementById("admin-status");
const login = document.getElementById("login-form");
const dashboard = document.getElementById("dashboard");
if (window.INVITATION_CONFIG?.supabaseUrl) {
  login.hidden = true;
  document.getElementById("cloud-organizer").hidden = false;
  document.getElementById("cloud-organizer-link").href = window.INVITATION_CONFIG.organizerUrl;
}
function message(text, error = false) {
  status.textContent = text;
  status.className = `form-status ${error ? "error" : "success"}`;
}
function signedOut() {
  token = "";
  submissions = [];
  dashboard.hidden = true;
  login.hidden = false;
  document.getElementById("submissions").replaceChildren();
}
async function request(path, options = {}) {
  const response = await fetch(base + path, {...options, headers: {"Content-Type": "application/json", ...(token ? {Authorization: `Bearer ${token}`} : {})}, signal: AbortSignal.timeout(15000)});
  const result = await response.json();
  if (!response.ok) {
    if (response.status === 401) signedOut();
    throw new Error(result.error || "The request could not be completed.");
  }
  return result;
}
async function refresh() {
  const result = await request("/api/submissions");
  submissions = result.submissions;
  const body = document.getElementById("submissions");
  body.replaceChildren();
  for (const entry of submissions) {
    const row = document.createElement("tr");
    for (const value of [entry.name, entry.attending === "yes" ? "Attending" : "Not attending", new Date(entry.created_at + "Z").toLocaleString()]) {
      const cell = document.createElement("td");
      cell.textContent = value;
      row.append(cell);
    }
    body.append(row);
  }
  document.getElementById("total").textContent = submissions.length;
  document.getElementById("yes").textContent = submissions.filter(entry => entry.attending === "yes").length;
  document.getElementById("no").textContent = submissions.filter(entry => entry.attending === "no").length;
  message(submissions.length ? "Guest list updated." : "No RSVPs yet. The first one will appear here.");
}
function report(error) {
  message(error instanceof SyntaxError || error.name === "TypeError" || error.name === "TimeoutError" ? "Couldn’t reach the organizer service. Please try again." : error.message, true);
}
login.addEventListener("submit", async event => {
  event.preventDefault();
  const button = login.querySelector("button");
  button.disabled = true;
  try {
    const result = await request("/api/login", {method: "POST", body: JSON.stringify({password: document.getElementById("password").value})});
    token = result.token;
    login.reset();
    login.hidden = true;
    dashboard.hidden = false;
    await refresh();
  } catch (error) { report(error); }
  finally { button.disabled = false; }
});
document.getElementById("refresh").addEventListener("click", () => refresh().catch(report));
document.getElementById("logout").addEventListener("click", async () => {
  try {
    await request("/api/logout", {method: "POST", body: "{}"});
    signedOut();
    message("Signed out.");
  } catch (error) { report(error); }
});
document.getElementById("export").addEventListener("click", () => {
  const safeCell = value => {
    let text = String(value);
    if (/^[\s]*[=+@-]/.test(text)) text = "'" + text;
    return '"' + text.replaceAll('"', '""') + '"';
  };
  const rows = [["Name", "Attending", "Submitted (UTC)"], ...submissions.map(entry => [entry.name, entry.attending, entry.created_at])];
  const url = URL.createObjectURL(new Blob(["\uFEFF" + rows.map(row => row.map(safeCell).join(",")).join("\r\n")], {type: "text/csv;charset=utf-8"}));
  const link = document.createElement("a");
  link.href = url;
  link.download = "third-floor-rsvps.csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});
