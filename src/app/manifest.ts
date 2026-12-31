import type { MetadataRoute } from "next";

/** Lets visitors add LocalPlay to a phone or computer and open it like an app. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "LocalPlay",
    short_name: "LocalPlay",
    description: "Find local sports, arts, fitness and community programs in Canada.",
    lang: "en-CA",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#ffd447",
    theme_color: "#ffffff",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Saved programs", url: "/watchlist", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
