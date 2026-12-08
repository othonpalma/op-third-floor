const config = window.INVITATION_CONFIG || {};
const apiBase = (config.apiBase || "").replace(/\/$/, "");
const maps = [["google-map", config.googleMapsUrl], ["apple-map", config.appleMapsUrl]];
for (const [id, address] of maps) {
  if (!address) continue;
  try {
    const url = new URL(address);
    if (url.protocol !== "https:") continue;
    const link = document.getElementById(id);
    link.href = url.href;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.removeAttribute("aria-disabled");
  } catch {}
}
if (maps.every(([id]) => document.getElementById(id).hasAttribute("href"))) {
  document.getElementById("map-note").textContent = "Choose your preferred maps app for the ranch location.";
}
const form = document.getElementById("rsvp-form");
let requestId = null;
let previousPayload = "";
form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const status = document.getElementById("rsvp-status");
  const button = form.querySelector("button");
  const data = new FormData(form);
  const payload = {name: data.get("name").trim(), attending: data.get("attending"), website: data.get("website")};
  if (payload.name.length < 2) {
    status.textContent = "Please enter your full name.";
    status.className = "form-status error";
    document.getElementById("guest-name").focus();
    return;
  }
  if (JSON.stringify(payload) !== previousPayload) {
    requestId = crypto.randomUUID();
    previousPayload = JSON.stringify(payload);
  }
  button.disabled = true;
  button.textContent = "Sending…";
  status.textContent = "";
  try {
    if (payload.website) throw new Error("Please reload the invitation and try again.");
    if (config.supabaseUrl) {
      const response = await fetch(`${config.supabaseUrl}/rest/v1/third_floor_rsvps`, {
        method: "POST",
        headers: {"Content-Type": "application/json", apikey: config.supabasePublishableKey, Prefer: "return=minimal"},
        body: JSON.stringify({id: requestId, name: payload.name, attending: payload.attending}),
        signal: AbortSignal.timeout(15000)
      });
      if (!response.ok) {
        const result = await response.json();
        if (!(response.status === 409 && result.code === "23505")) {
          throw new Error("Your RSVP could not be saved. Please try again shortly.");
        }
      }
    } else {
      const response = await fetch(`${apiBase}/api/rsvp`, {
        method: "POST", headers: {"Content-Type": "application/json"},
        body: JSON.stringify({...payload, requestId}), signal: AbortSignal.timeout(15000)
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Your RSVP could not be saved. Please try again.");
    }
    status.textContent = payload.attending === "yes" ? "You’re on the list. See you at the ranch!" : "Your response is saved. You’ll be missed!";
    status.className = "form-status success";
    button.textContent = "RSVP received";
    for (const input of form.querySelectorAll("input")) input.disabled = true;
    if (document.getElementById("guest-details").open) loadGuests();
  } catch (error) {
    status.textContent = error instanceof SyntaxError || error.name === "TypeError" || error.name === "TimeoutError"
      ? "We couldn’t reach the RSVP service. Your response has not been confirmed. Please try again shortly."
      : error.message;
    status.className = "form-status error";
    button.disabled = false;
    button.textContent = "Send my RSVP";
  }
});

const guestDetails = document.getElementById("guest-details");
const guestRefresh = document.getElementById("guest-refresh");
let loadingGuests = false;
async function loadGuests() {
  if (loadingGuests) return;
  loadingGuests = true;
  guestRefresh.disabled = true;
  const status = document.getElementById("guest-status");
  const list = document.getElementById("guest-names");
  list.replaceChildren();
  status.textContent = "Checking the guest list…";
  try {
    if (!config.supabaseUrl) throw new Error("Guest list is not configured.");
    const names = [];
    let offset = 0;
    while (true) {
      const response = await fetch(`${config.supabaseUrl}/rest/v1/third_floor_attendees?select=name&order=name.asc&limit=1000&offset=${offset}`, {
        headers: {apikey: config.supabasePublishableKey}, cache: "no-store", signal: AbortSignal.timeout(15000)
      });
      if (!response.ok) throw new Error("Guest list unavailable.");
      const entries = await response.json();
      if (!Array.isArray(entries) || entries.some(entry => typeof entry.name !== "string")) throw new Error("Invalid guest list.");
      names.push(...entries.map(entry => entry.name));
      if (entries.length < 1000) break;
      offset += entries.length;
    }
    for (const name of names) {
      const item = document.createElement("li");
      item.textContent = name;
      list.append(item);
    }
    status.textContent = names.length ? `${names.length} ${names.length === 1 ? "name" : "names"} on the list. See you at the ranch.` : "No accepted RSVPs yet. Be the first on the list.";
  } catch {
    status.textContent = "We couldn’t load the guest list. Please try refreshing it.";
  } finally {
    loadingGuests = false;
    guestRefresh.disabled = false;
  }
}
guestDetails.addEventListener("toggle", () => { if (guestDetails.open) loadGuests(); });
guestRefresh.addEventListener("click", loadGuests);
