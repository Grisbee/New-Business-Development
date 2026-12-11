"use client";

import { useEffect, useState } from "react";
import { useApp } from "@/components/AppShell";

export type Ad = {
  id: string;
  title: string;
  body: string | null;
  advertiser: string;
  cta: string;
  url: string;
  image_url: string | null;
  image_credit: string | null;
  placement: "public" | "community" | "both";
};

// The live ads for a list, loaded once per list.
export function useAds(list: "public" | "community") {
  const { data } = useApp();
  const [ads, setAds] = useState<Ad[]>([]);
  useEffect(() => {
    let cancelled = false;
    void data.supabase
      .from("ads")
      .select("id, title, body, advertiser, cta, url, image_url, image_credit, placement")
      .in("placement", [list, "both"])
      .order("created_at")
      .then(({ data: rows }) => {
        if (!cancelled) setAds((rows ?? []) as Ad[]);
      });
    return () => {
      cancelled = true;
    };
  }, [data.supabase, list]);
  return ads;
}

// First ad after the third card, then one every 15 cards.
const FIRST_AD_AFTER = 3;
const AD_EVERY = 15;

// The cards with ads slotted in, taking turns when there are several.
export function withAds<T>(cards: T[], ads: Ad[], render: (x: T) => React.ReactNode): React.ReactNode[] {
  const out: React.ReactNode[] = [];
  let slot = 0;
  cards.forEach((c, i) => {
    out.push(render(c));
    const n = i + 1;
    if (ads.length && (n === FIRST_AD_AFTER || (n > FIRST_AD_AFTER && (n - FIRST_AD_AFTER) % AD_EVERY === 0))) {
      const ad = ads[slot++ % ads.length];
      out.push(<AdCard key={`ad-${n}-${ad.id}`} ad={ad} />);
    }
  });
  // A short list still shows one, at the end.
  if (ads.length && cards.length > 0 && cards.length < FIRST_AD_AFTER) out.push(<AdCard key={`ad-end-${ads[0].id}`} ad={ads[0]} />);
  return out;
}

function AdCard({ ad }: { ad: Ad }) {
  const external = ad.url.startsWith("https://");
  return (
    <a className="card has-img ad-card" href={ad.url} {...(external ? { target: "_blank", rel: "noopener noreferrer sponsored" } : {})}>
      {ad.image_url && (
        <div className="banner" style={{ backgroundImage: `url("${ad.image_url}")` }}>
          <span className="ad-pill">Sponsored</span>
          {ad.image_credit && <small className="ad-credit">Photo: {ad.image_credit}</small>}
        </div>
      )}
      <div className="card-top">
        <div className="card-main">
          {!ad.image_url && <span className="ad-pill inline">Sponsored</span>}
          <h3>{ad.title}</h3>
          {ad.body && <div className="sub">{ad.body}</div>}
        </div>
      </div>
      <div className="card-foot">
        <span className="muted">{ad.advertiser}</span>
        <span className="spacer" />
        <span className="btn primary">{ad.cta}</span>
      </div>
    </a>
  );
}
