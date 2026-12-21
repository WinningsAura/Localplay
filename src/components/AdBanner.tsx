"use client";

import { useEffect, useState } from "react";
import { recordOutboundClick } from "../lib/outboundClicks";

type Advertisement = {
  id: string;
  imageUrl: string;
  targetUrl: string;
  alt: string;
};

type AdBannerProps = {
  slot: string;
  format?: "leaderboard" | "rectangle";
};

export default function AdBanner({ slot, format = "leaderboard" }: AdBannerProps) {
  const [advertisement, setAdvertisement] = useState<Advertisement | null>(null);

  useEffect(() => {
    fetch(`/api/advertisements?slot=${encodeURIComponent(slot)}`)
      .then(async (response) => response.ok ? response.json() : null)
      .then(setAdvertisement)
      .catch(() => setAdvertisement(null));
  }, [slot]);

  if (!advertisement) return null;

  return <aside className={`adWrap adWrap--${format} shell`} aria-label="Advertisement">
    <span className="adLabel">Advertisement</span>
    <a className="adSlot adSlot--live" href={advertisement.targetUrl} target="_blank" rel="sponsored noreferrer" data-ad-slot={slot} data-ad-id={advertisement.id} onClick={() => recordOutboundClick({ targetUrl: advertisement.targetUrl, kind: "advertisement", sourceId: advertisement.id, label: slot })}>
      {/* Advertiser-supplied creative; native img supports local and remote campaign assets. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={advertisement.imageUrl} alt={advertisement.alt} />
    </a>
  </aside>;
}
