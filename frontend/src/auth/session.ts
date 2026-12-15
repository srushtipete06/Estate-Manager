/**
 * The saved login lives in localStorage ("token" + "user"). These helpers say
 * whether it is still usable, so the app can open straight on the dashboard
 * after a restart instead of always showing the login page.
 */

/** Seconds-since-epoch expiry from a JWT, or null if it cannot be read. */
function tokenExpiry(token: string): number | null {
  try {
    const payload = token.split(".")[1];
    if (!payload) return null;
    const json = atob(payload.replace(/-/g, "+").replace(/_/g, "/"));
    const exp = JSON.parse(json)?.exp;
    return typeof exp === "number" ? exp : null;
  } catch {
    return null;
  }
}

/** Removes the saved login, keeping theme and language choices. */
export function clearSession() {
  localStorage.removeItem("token");
  localStorage.removeItem("user");
}

/** True when a login is saved and has not expired. Clears an expired one. */
export function hasValidSession(): boolean {
  const token = localStorage.getItem("token");
  const user = localStorage.getItem("user");
  if (!token || !user) return false;
  const exp = tokenExpiry(token);
  if (exp !== null && exp * 1000 <= Date.now()) {
    clearSession();
    return false;
  }
  return true;
}
