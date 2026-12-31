"use client";

import { useEffect, useState } from "react";

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };

/** Invites visitors to add LocalPlay to their home screen. Hidden once it is installed, or where a browser cannot do it. */
export default function InstallApp() {
  const [device, setDevice] = useState<"iphone" | "android" | "">("");
  const [install, setInstall] = useState<InstallEvent | null>(null);
  const [installed, setInstalled] = useState(false);

  useEffect(() => {
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    if (matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone) { setInstalled(true); return; }
    const agent = navigator.userAgent;
    if (/iPhone|iPad|iPod/.test(agent) || (/Macintosh/.test(agent) && navigator.maxTouchPoints > 1)) setDevice("iphone");
    else if (/Android/.test(agent)) setDevice("android");
    const ready = (event: Event) => { event.preventDefault(); setInstall(event as InstallEvent); };
    const done = () => setInstalled(true);
    window.addEventListener("beforeinstallprompt", ready);
    window.addEventListener("appinstalled", done);
    return () => { window.removeEventListener("beforeinstallprompt", ready); window.removeEventListener("appinstalled", done); };
  }, []);

  if (installed || (!install && !device)) return null;
  return (
    <section className="installApp shell" aria-labelledby="install-title">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/icons/icon-192.png" alt="" width={84} height={84} />
      <div>
        <h2 id="install-title">Keep LocalPlay handy</h2>
        {install
          ? <p>Add it to your {device ? "home screen" : "computer"} and open it like an app. It is free, with no app store.</p>
          : device === "iphone"
            ? <p>Tap your browser&rsquo;s <strong>Share</strong> button, then <strong>Add to Home Screen</strong>. It is free, with no app store.</p>
            : <p>Open your browser&rsquo;s <strong>⋮</strong> menu, then tap <strong>Add to Home screen</strong>. It is free, with no app store.</p>}
      </div>
      {install && <button type="button" onClick={() => { void install.prompt(); void install.userChoice.then(() => setInstall(null)); }}>Add LocalPlay</button>}
    </section>
  );
}
