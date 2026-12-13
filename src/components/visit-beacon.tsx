"use client";
import { useEffect } from "react";
/** Viens apmeklējums sesijā: avots (Google/FB/TikTok/UTM) uz /api/visit, bez sīkdatnēm. */
export function VisitBeacon() {
  useEffect(() => {
    try {
      if (sessionStorage.getItem("vv-visit")) return;
      sessionStorage.setItem("vv-visit", "1");
      const q = new URLSearchParams(location.search);
      let ref = "";
      try { ref = document.referrer ? new URL(document.referrer).hostname : ""; } catch {}
      if (ref.endsWith("vienavieta.lv")) ref = "";
      fetch("/api/visit", { method: "POST", headers: { "content-type": "application/json" }, keepalive: true,
        body: JSON.stringify({ ref, path: location.pathname, utm_source: q.get("utm_source") ?? "", utm_medium: q.get("utm_medium") ?? "", utm_campaign: q.get("utm_campaign") ?? "" }) }).catch(() => {});
    } catch {}
  }, []);
  return null;
}
