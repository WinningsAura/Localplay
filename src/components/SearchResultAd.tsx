"use client";

import { useEffect, useState } from "react";
import { recordOutboundClick } from "../lib/outboundClicks";

type Ad = {
  id: string;
  kind: string;
  headline: string;
  body: string;
  imageUrl?: string;
  targetUrl: string;
  alt: string;
  community: string;
};

export default function SearchResultAd({
  community,
  province,
  placement = "left",
}: {
  community: string;
  province: string;
  placement?: "left" | "right";
}) {
  const [ad, setAd] = useState<Ad | null>(null);

  useEffect(() => {
    if (!community) return;

    fetch(
      `/api/advertisements?slot=search-results&community=${encodeURIComponent(community)}&province=${encodeURIComponent(province)}&rotation=${placement === "right" ? 1 : 0}`,
    )
      .then((response) => (response.status === 204 ? null : response.json()))
      .then(setAd)
      .catch(() => setAd(null));
  }, [community, placement, province]);

  if (!ad) return null;

  return (
    <aside className="searchResultAd" aria-label="Advertisement">
      <span>SPONSORED · {ad.community}</span>
      {/* Advertiser-supplied images can be local or remote campaign assets. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {ad.imageUrl && <img src={ad.imageUrl} alt={ad.alt} />}
      <div>
        <small>
          {ad.kind === "program" ? "PROMOTED PROGRAM" : "LOCAL ADVERTISEMENT"}
        </small>
        <h3>{ad.headline}</h3>
        <p>{ad.body}</p>
      </div>
      <a
        href={ad.targetUrl}
        onClick={() =>
          recordOutboundClick({
            targetUrl: ad.targetUrl,
            kind: "advertisement",
            sourceId: ad.id,
            label: ad.headline,
          })
        }
      >
        Learn more →
      </a>
    </aside>
  );
}
