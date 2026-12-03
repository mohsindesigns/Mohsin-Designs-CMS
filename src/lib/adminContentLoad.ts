import { adminApiUrl } from "./adminApi";

// Several admin panels mount together and each loaded the full ~1.5 MB site content on its own.
// Requests that start while one is already in flight share it; nothing is cached once it settles,
// so every later load (and every save's fresh re-read) still hits the server.
let inFlight: Promise<any> | null = null;

export async function loadAdminContent(): Promise<any> {
  if (!inFlight) {
    inFlight = fetch(adminApiUrl("/api/content"), { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) throw new Error(`content ${res.status}`);
        return res.json();
      })
      .finally(() => {
        setTimeout(() => { inFlight = null; }, 0);
      });
  }
  // Each caller gets its own copy, so one panel mutating its data can't leak into another.
  return structuredClone(await inFlight);
}
