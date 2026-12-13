"use client";

import { useEffect, useRef, useState } from "react";
import { useApp } from "@/components/AppShell";
import { Ic } from "@/components/Icons";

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
      .then(({ data: rows }) => {
        // Shuffled on every load: short lists only have room for one ad, so
        // each advertiser gets its turn.
        if (!cancelled) setAds(shuffle((rows ?? []) as Ad[]));
      });
    return () => {
      cancelled = true;
    };
  }, [data.supabase, list]);
  return ads;
}

// Counts a view or a click; the database keeps one per person per hour.
// Fire and forget: a lost count must never get in the way of the ad.
function track(supabase: ReturnType<typeof useApp>["data"]["supabase"], ad: Ad, kind: "view" | "click") {
  void supabase.rpc("record_ad_event", { p_ad: ad.id, p_kind: kind }).then(({ error }) => {
    if (error) console.warn("ad event not recorded", kind, error.message);
  });
}

// Counts a view once half the card has been on screen.
function useViewCount(ad: Ad) {
  const { data } = useApp();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          track(data.supabase, ad, "view");
          io.disconnect();
        }
      },
      { threshold: 0.5 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [data.supabase, ad]);
  return ref;
}

function shuffle<T>(xs: T[]): T[] {
  const out = [...xs];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// First ad after the third card, then one every 15 cards.
const FIRST_AD_AFTER = 3;
const AD_EVERY = 15;

// The cards with ads slotted in, taking turns when there are several.
// `small`: the Activities layout (thumbnail, no text), as tall as its cards.
export function withAds<T>(cards: T[], ads: Ad[], render: (x: T) => React.ReactNode, small = false): React.ReactNode[] {
  const out: React.ReactNode[] = [];
  let slot = 0;
  cards.forEach((c, i) => {
    out.push(render(c));
    const n = i + 1;
    if (ads.length && (n === FIRST_AD_AFTER || (n > FIRST_AD_AFTER && (n - FIRST_AD_AFTER) % AD_EVERY === 0))) {
      const ad = ads[slot++ % ads.length];
      out.push(<AdCard key={`ad-${n}-${ad.id}`} ad={ad} small={small} />);
    }
  });
  // A short list still shows one, at the end.
  if (ads.length && cards.length > 0 && cards.length < FIRST_AD_AFTER) out.push(<AdCard key={`ad-end-${ads[0].id}`} ad={ads[0]} small={small} />);
  return out;
}

// Same size as an event card: the start of the text, 中文 / EN when the ad
// comes in both languages; a tap opens the whole ad in the side panel.
function AdCard({ ad, small }: { ad: Ad; small: boolean }) {
  const { openAd } = useApp();
  const seen = useViewCount(ad);
  const [zh, setZh] = useState(false);
  const t = adText(ad, zh);
  const open = () => openAd(ad, zh);
  const lang = hasZh(ad) && (
    <button
      type="button"
      className="ad-lang"
      onClick={(ev) => {
        ev.stopPropagation();
        setZh((v) => !v);
      }}
    >
      {zh ? "EN" : "中文"}
    </button>
  );
  const keys = {
    role: "button",
    tabIndex: 0,
    "aria-label": `Sponsored: ${t.title}`,
    onClick: open,
    onKeyDown: (ev: React.KeyboardEvent) => {
      if (ev.target === ev.currentTarget && (ev.key === "Enter" || ev.key === " ")) {
        ev.preventDefault();
        open();
      }
    },
  };
  if (small)
    return (
      <div className="card ad-card" ref={seen} {...keys}>
        <div className="card-top">
          <span className="thumb ad-thumb" style={ad.image_url ? { backgroundImage: `url("${ad.image_url}")` } : undefined} />
          <div className="card-main">
            <div className="when">Sponsored</div>
            <h3>{t.title}</h3>
            <div className="sub">{ad.advertiser}</div>
          </div>
        </div>
        <div className="card-foot">
          {lang}
          <span className="spacer" />
          <AdLink ad={ad} className="btn primary">
            {t.cta}
          </AdLink>
        </div>
      </div>
    );
  return (
    <div
      className="card has-img ad-card"
      ref={seen}
      role="button"
      tabIndex={0}
      aria-label={`Sponsored: ${t.title}`}
      onClick={open}
      onKeyDown={(ev) => {
        if (ev.target === ev.currentTarget && (ev.key === "Enter" || ev.key === " ")) {
          ev.preventDefault();
          open();
        }
      }}
    >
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
          <h3>{t.title}</h3>
          {t.body && <div className="sub ad-body">{t.body}</div>}
        </div>
      </div>
      <div className="card-foot">
        <span className="muted">{ad.advertiser}</span>
        <span className="spacer" />
        <AdLink ad={ad} className="btn primary">
          {t.cta}
        </AdLink>
      </div>
    </div>
  );
}

const hasZh = (ad: Ad) => !!(ad.title_zh || ad.body_zh);
const adText = (ad: Ad, zh: boolean) => ({
  title: (zh && ad.title_zh) || ad.title,
  body: zh ? (ad.body_zh ?? ad.body) : ad.body,
  cta: (zh && ad.cta_zh) || ad.cta,
});

function AdLink({ ad, className, children }: { ad: Ad; className: string; children: React.ReactNode }) {
  const { data } = useApp();
  const external = ad.url.startsWith("https://");
  return (
    <a
      className={className}
      href={ad.url}
      onClick={(ev) => {
        ev.stopPropagation();
        track(data.supabase, ad, "click");
      }} {...(external ? { target: "_blank", rel: "noopener noreferrer sponsored" } : {})}>
      {children}
    </a>
  );
}

// The whole ad in the side panel, laid out like an event.
export function AdDetail({ ad, zh: zh0, onClose }: { ad: Ad; zh: boolean; onClose: () => void }) {
  const [zh, setZh] = useState(zh0);
  const t = adText(ad, zh);
  return (
    <>
      <div className="dscroll">
        <div className={`hero${ad.image_url ? "" : " ph"}`} style={ad.image_url ? { backgroundImage: `url("${ad.image_url}")` } : { background: "var(--ink-3)" }}>
          {ad.image_credit && <small className="hero-credit">Photo: {ad.image_credit}</small>}
          <button className="hero-back" aria-label="Back" onClick={onClose}>
            <Ic name="back" size={22} width={2.2} />
          </button>
          {hasZh(ad) && (
            <div className="hero-actions">
              <button type="button" className="ad-lang hero-lang" onClick={() => setZh((v) => !v)}>
                {zh ? "EN" : "中文"}
              </button>
            </div>
          )}
        </div>
        <div className="dbody" lang={zh ? "zh-Hant" : undefined}>
          <div className="dhead">
            <span className="dtag">Sponsored · {ad.advertiser}</span>
            <h2>{t.title}</h2>
          </div>
          {t.body && <p className="desc-text">{t.body}</p>}
        </div>
      </div>
      <div className="dbar">
        <span className="total">
          Sponsored
          <b>{ad.advertiser}</b>
        </span>
        <AdLink ad={ad} className="btn lg primary">
          {t.cta}
        </AdLink>
      </div>
    </>
  );
}
