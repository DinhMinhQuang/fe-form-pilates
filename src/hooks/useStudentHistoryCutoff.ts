import { useSyncExternalStore } from "react";

const CUTOFF = Date.parse("2026-12-14T00:00:00+07:00");
const MAX_TIMEOUT_MS = 2_147_483_647;

export const studentHistoryCutoffLabel = new Intl.DateTimeFormat("vi-VN", {
  timeZone: "Asia/Ho_Chi_Minh",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
}).format(CUTOFF);

export function isOnOrAfterStudentCutoff(timestamp: string) {
  return Date.parse(timestamp) >= CUTOFF;
}

function subscribe(onChange: () => void) {
  let timer: number | undefined;

  function update() {
    window.clearTimeout(timer);
    const remaining = CUTOFF - Date.now();
    if (remaining > 0) {
      timer = window.setTimeout(update, Math.min(remaining, MAX_TIMEOUT_MS));
    }
    onChange();
  }

  update();
  document.addEventListener("visibilitychange", update);
  return () => {
    window.clearTimeout(timer);
    document.removeEventListener("visibilitychange", update);
  };
}

export function useStudentHistoryCutoff() {
  return useSyncExternalStore(subscribe, () => Date.now() >= CUTOFF, () => false);
}
