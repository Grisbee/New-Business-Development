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
  title_zh: string | null;
  body_zh: string | null;
  cta_zh: string | null;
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
      .select("id, title, body, advertiser, cta, url, image_url, image_credit, title_zh, body_zh, cta_zh, placement")
      .in("placement", [list, "both"])
      .order("created_at", { ascending: false })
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

// Same size as an event card: the start of the text, "More" for the rest,
// and 中文 / EN when the ad comes in both languages.
function AdCard({ ad }: { ad: Ad }) {
  const [zh, setZh] = useState(false);
  const [more, setMore] = useState(false);
  const bilingual = !!(ad.title_zh || ad.body_zh);
  const title = (zh && ad.title_zh) || ad.title;
  const body = zh ? (ad.body_zh ?? ad.body) : ad.body;
  const cta = (zh && ad.cta_zh) || ad.cta;
  const external = ad.url.startsWith("https://");
  const lang = bilingual && (
    <button type="button" className="ad-lang" lang={zh ? "en" : "zh-Hant"} onClick={() => setZh((v) => !v)}>
      {zh ? "EN" : "中文"}
    </button>
  );
  return (
    <div className="card has-img ad-card">
      {ad.image_url && (
        <div className="banner" style={{ backgroundImage: `url("${ad.image_url}")` }}>
          <span className="ad-pill">Sponsored</span>
          {lang}
          {ad.image_credit && <small className="ad-credit">Photo: {ad.image_credit}</small>}
        </div>
      )}
      <div className="card-top">
        <div className="card-main" lang={zh ? "zh-Hant" : undefined}>
          {!ad.image_url && (
            <div className="ad-row">
              <span className="ad-pill inline">Sponsored</span>
              {lang}
            </div>
          )}
          <h3>{title}</h3>
          {body && (
            <>
              <div className={`sub ad-body${more ? " open" : ""}`}>{body}</div>
              <button type="button" className="ad-more" onClick={() => setMore((v) => !v)}>
                {more ? "Less" : "More"}
              </button>
            </>
          )}
        </div>
      </div>
      <div className="card-foot">
        <span className="muted">{ad.advertiser}</span>
        <span className="spacer" />
        <a className="btn primary" href={ad.url} {...(external ? { target: "_blank", rel: "noopener noreferrer sponsored" } : {})}>
          {cta}
        </a>
      </div>
    </div>
  );
}
