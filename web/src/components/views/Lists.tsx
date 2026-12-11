"use client";

import Link from "next/link";
import { useState } from "react";
import { useApp, type UiState } from "@/components/AppShell";
import { Avatar } from "@/components/Avatar";
import { useAds, withAds } from "@/components/AdCard";
import { Ic } from "@/components/Icons";
import { DOW, MON, REPEAT_LABEL, goingText, chatTime, dm, fmtShort, imageUrl, parse, presets, priceLabel, to12h } from "@/lib/format";
import { nameOf, type ChatSummary, type EventRow, type Thread } from "@/lib/types";

// Public: what venues run. Community: what people get together for.
// Threads: what a community is about.
export const TAGS = {
  public: ["Clubs", "Live Music", "Bars", "Food", "Festivals", "Arts", "Workshops", "Markets", "Sports"],
  community: ["Social", "Sports", "Outdoors", "Trips", "Food", "Nightlife", "Culture", "Language", "Games", "Study", "Other"],
  threads: ["Social", "Outdoors", "Sports", "Music", "Nightlife", "Food", "Travel", "Culture", "Art", "Language", "Gaming", "Tech", "Study", "Wellness", "Pets", "Housing", "Volunteering"],
};

// The community tag an event gets by default when posted in a thread.
export function tagForThread(threadTag: string | undefined): string {
  if (!threadTag) return "Outdoors";
  if (TAGS.community.includes(threadTag)) return threadTag;
  return { Travel: "Trips", Gaming: "Games", Music: "Culture", Art: "Culture", Wellness: "Sports" }[threadTag] ?? "Other";
}
const PLACEHOLDER = { public: "Search events or venues", community: "Search activities", threads: "Search sidequests" };
type ListKey = keyof typeof TAGS;

// Cards and rows open the event; this makes them reachable by keyboard
// (Tab, then Enter or Space) like the buttons inside them.
export function openable(open: () => void, label: string) {
  return {
    role: "button",
    tabIndex: 0,
    "aria-label": label,
    onKeyDown: (ev: React.KeyboardEvent) => {
      if (ev.target === ev.currentTarget && (ev.key === "Enter" || ev.key === " ")) {
        ev.preventDefault();
        open();
      }
    },
  };
}

export const NoResults = () => <div className="empty">No matches. Try another word, tag or date range.</div>;

/* ---------------------------------------------------------------- toolbar */

function Toolbar({ k }: { k: ListKey }) {
  const { ui, setUi, today } = useApp();
  const p = ui.panel[k];
  const tag = ui.tag[k];
  const hasDates = k !== "threads";
  const r = hasDates ? ui.range[k as "public" | "community"] : null;
  const set = (fn: (u: UiState) => UiState) => setUi(fn);
  const setPanel = (v: "tags" | "dates") => set((u) => ({ ...u, panel: { ...u.panel, [k]: u.panel[k] === v ? null : v } }));
  const setTag = (v: string) => set((u) => ({ ...u, tag: { ...u.tag, [k]: v === "All" ? null : v }, panel: { ...u.panel, [k]: null } }));
  const setRange = (v: { from: string; to: string } | null, close = true) =>
    set((u) => ({ ...u, range: { ...u.range, [k]: v }, panel: close ? { ...u.panel, [k]: null } : u.panel }));

  const onDate = (end: "from" | "to", value: string) => {
    const cur = { ...(r ?? { from: "", to: "" }), [end]: value };
    if (cur.from && !cur.to) cur.to = cur.from;
    if (cur.to && !cur.from) cur.from = cur.to;
    if (cur.from > cur.to) [cur.from, cur.to] = [cur.to, cur.from];
    setRange(cur.from ? cur : null, false);
  };

  const cur = r ? `${r.from}|${r.to}` : "|";
  return (
    <>
      <div className="toolbar">
        <label className="searchbox">
          <Ic name="search" size={16} />
          <input
            type="search"
            autoComplete="off"
            placeholder={PLACEHOLDER[k]}
            value={ui.q[k]}
            onChange={(e) => {
              const v = e.target.value;
              set((u) => ({ ...u, q: { ...u.q, [k]: v } }));
            }}
          />
        </label>
        <button className={`tbtn${p === "tags" ? " open" : ""}${tag ? " set" : ""}`} aria-label="Tags" onClick={() => setPanel("tags")}>
          <Ic name="tag" size={18} />
        </button>
        {hasDates && (
          <button className={`tbtn${p === "dates" ? " open" : ""}${r ? " set" : ""}`} aria-label="Dates" onClick={() => setPanel("dates")}>
            <Ic name="calendar" size={18} />
          </button>
        )}
      </div>
      {p === "tags" && (
        <div className="panel">
          <span className="panel-label">Filter by tag</span>
          <div className="panel-chips">
            {["All", ...TAGS[k]].map((t) => (
              <button key={t} className={`chip${(tag || "All") === t ? " active" : ""}`} onClick={() => setTag(t)}>
                {t}
              </button>
            ))}
          </div>
        </div>
      )}
      {p === "dates" && (
        <div className="panel">
          <span className="panel-label">When</span>
          <div className="panel-chips">
            {presets(today).map(([l, v]) => (
              <button
                key={l}
                className={`chip${cur === v ? " active" : ""}`}
                onClick={() => {
                  const [from, to] = v.split("|");
                  setRange(from ? { from, to } : null);
                }}
              >
                {l}
              </button>
            ))}
          </div>
          <div className="row2">
            <label className="field">
              From
              <input type="date" min={today} value={r?.from ?? ""} onChange={(e) => onDate("from", e.target.value)} />
            </label>
            <label className="field">
              To
              <input type="date" min={today} value={r?.to ?? ""} onChange={(e) => onDate("to", e.target.value)} />
            </label>
          </div>
        </div>
      )}
      {!p && (tag || r) && (
        <div className="active-filter">
          Showing{" "}
          {tag && (
            <button aria-label={`Clear tag ${tag}`} onClick={() => setTag("All")}>
              {tag} <Ic name="x" size={12} width={2.6} />
            </button>
          )}
          {r && (
            <button aria-label="Clear dates" onClick={() => setRange(null)}>
              {dm(r.from)} – {dm(r.to)} <Ic name="x" size={12} width={2.6} />
            </button>
          )}
        </div>
      )}
    </>
  );
}

function useFiltered<T extends { tag: string }>(k: ListKey, items: T[], hay: (x: T) => string, date?: (x: T) => string) {
  const { ui } = useApp();
  const tag = ui.tag[k];
  const q = ui.q[k].trim().toLowerCase();
  const r = k === "threads" ? null : ui.range[k];
  return items.filter(
    (x) => (!tag || x.tag === tag) && (!q || hay(x).toLowerCase().includes(q)) && (!r || !date || (date(x) >= r.from && date(x) <= r.to)),
  );
}

/* ------------------------------------------------------------- paging */

const PAGE_SIZE = 30;

// One page of a filtered list; a new search, tag or date range goes back to
// page 1.
function usePage<T>(k: "public" | "community", items: T[]) {
  const { ui } = useApp();
  const key = JSON.stringify([ui.q[k], ui.tag[k], ui.range[k]]);
  const [st, setSt] = useState<{ key: string; page: number; dir: "next" | "prev" | null }>({ key, page: 1, dir: null });
  const pages = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
  const page = st.key === key ? Math.min(st.page, pages) : 1;
  const dir = st.key === key ? st.dir : null;
  const go = (n: number) => {
    setSt({ key, page: n, dir: n > page ? "next" : "prev" });
    document.querySelector(".view")?.scrollTo({ top: 0 });
  };
  return { shown: items.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE), page, pages, go, total: items.length, dir };
}

// The current page's cards, sliding in from the side of the page we came from.
function PageCards({ page, dir, children }: { page: number; dir: "next" | "prev" | null; children: React.ReactNode }) {
  return (
    <div key={page} className={`page-cards${dir ? ` cal-slide-${dir}` : ""}`}>
      {children}
    </div>
  );
}

// 1 … 4 5 6 … 12
function pageNums(page: number, pages: number): (number | null)[] {
  const keep = new Set([1, pages, page - 1, page, page + 1].filter((n) => n >= 1 && n <= pages));
  const out: (number | null)[] = [];
  [...keep].sort((a, b) => a - b).forEach((n, i, a) => {
    if (i && n - a[i - 1] > 1) out.push(null);
    out.push(n);
  });
  return out;
}

function Pager({ page, pages, go, total }: { page: number; pages: number; go: (n: number) => void; total: number }) {
  if (pages < 2) return null;
  const from = (page - 1) * PAGE_SIZE + 1;
  return (
    <nav className="pager" aria-label="Pages">
      <div className="pager-row">
        <button type="button" className="pager-arrow" disabled={page === 1} onClick={() => go(page - 1)} aria-label="Previous page">
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
            <path d="m15 5-7 7 7 7" />
          </svg>
        </button>
        {pageNums(page, pages).map((n, i) =>
          n === null ? (
            <span key={`gap${i}`} className="pager-gap">
              …
            </span>
          ) : (
            <button type="button" key={n} className={n === page ? "on" : ""} aria-current={n === page ? "page" : undefined} onClick={() => go(n)}>
              {n}
            </button>
          ),
        )}
        <button type="button" className="pager-arrow" disabled={page === pages} onClick={() => go(page + 1)} aria-label="Next page">
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
            <path d="m9 5 7 7-7 7" />
          </svg>
        </button>
      </div>
      <div className="pager-info">
        {from}–{Math.min(page * PAGE_SIZE, total)} of {total}
      </div>
    </nav>
  );
}

/* ---------------------------------------------------------- shared pieces */

export function Datebox({ iso }: { iso: string }) {
  const t = parse(iso);
  return (
    <div className="datebox">
      <div className="dow">{DOW[t.getDay()].toUpperCase()}</div>
      <div className="dnum">{t.getDate()}</div>
      <div className="mon">{MON[t.getMonth()]}</div>
    </div>
  );
}

// Events without a photo borrow their thread's icon tile, as in the mockup.
export function Thumb({ e, cls }: { e: EventRow; cls: string }) {
  const { data } = useApp();
  const src = imageUrl(e.image);
  // eslint-disable-next-line @next/next/no-img-element -- thumbnails from storage or demo files
  if (src) return <img className={cls} src={src} alt="" />;
  const t = data.threads.find((x) => x.id === e.thread_id);
  return (
    <span className={`${cls} ph`} style={{ background: t?.color ?? "var(--ink-3)" }}>
      <Ic name={t?.icon ?? "users"} size={24} />
    </span>
  );
}

function ChatButton({ e }: { e: EventRow }) {
  const { data, openChat } = useApp();
  const unread = data.chats.get(`event:${e.id}`)?.unread ?? 0;
  return (
    <button
      className="chatbtn"
      aria-label="Open event chat"
      onClick={(ev) => {
        ev.stopPropagation();
        openChat({ type: "event", id: e.id });
      }}
    >
      <Ic name="chat" size={17} />
      {unread ? <span className="badge">{unread}</span> : null}
    </button>
  );
}

// Share an event: the phone's share sheet, or the link copied.
export function useShareEvent() {
  const { toast } = useApp();
  return async (e: EventRow) => {
    const url = `${window.location.origin}/?event=${e.id}`;
    const text = `${e.title} · ${fmtShort(e.next_on)} ${to12h(e.starts_at)} · ${e.place}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: e.title, text, url });
        return;
      } catch (err) {
        if ((err as Error).name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      toast("Link copied · paste it anywhere");
    } catch {
      toast(url);
    }
  };
}

export function ShareButton({ e, className = "chatbtn", size = 17 }: { e: EventRow; className?: string; size?: number }) {
  const share = useShareEvent();
  return (
    <button
      className={className}
      aria-label={`Share ${e.title}`}
      onClick={(ev) => {
        ev.stopPropagation();
        void share(e);
      }}
    >
      <Ic name="share" size={size} width={2.2} />
    </button>
  );
}
export { ChatButton };

export function ActionButtons({ e, compact }: { e: EventRow; compact?: boolean }) {
  const { isGoing, isFull, toggleJoin, openDetail, data, isPending } = useApp();
  if (isPending(`join:${e.id}`))
    return (
      <button className="btn" disabled aria-busy>
        <span className="spinner" aria-hidden />
        {isGoing(e.id) || data.going.has(e.id) ? "Leaving…" : "Joining…"}
      </button>
    );
  const stop = (fn: () => void) => (ev: React.MouseEvent) => {
    ev.stopPropagation();
    fn();
  };
  if (isGoing(e.id))
    return (
      <>
        <ChatButton e={e} />
        {!compact && (
          <button className="btn on" onClick={stop(() => void toggleJoin(e))}>
            ✓ Going
          </button>
        )}
      </>
    );
  if (data.going.get(e.id)?.status === "requested")
    return (
      <button className="btn" onClick={stop(() => void toggleJoin(e))}>
        Requested
      </button>
    );
  if (data.going.get(e.id)?.status === "waitlist")
    return (
      <button className="btn" onClick={stop(() => void toggleJoin(e))}>
        On waitlist
      </button>
    );
  if (e.join_mode === "approval")
    return (
      <button className="btn primary" onClick={stop(() => void toggleJoin(e))}>
        Request
      </button>
    );
  if (isFull(e))
    return (
      <button className="btn" onClick={stop(() => void toggleJoin(e))}>
        Waitlist
      </button>
    );
  if (e.tickets.length)
    return (
      <button className="btn primary" onClick={stop(() => openDetail(e.id))}>
        Tickets
      </button>
    );
  return (
    <button className="btn primary" onClick={stop(() => void toggleJoin(e))}>
      Join
    </button>
  );
}

export function ERow({ e, showDate = true, showTag = false }: { e: EventRow; showDate?: boolean; showTag?: boolean }) {
  const { openDetail } = useApp();
  return (
    <div className="erow" onClick={() => openDetail(e.id)} {...openable(() => openDetail(e.id), e.title)}>
      <Thumb e={e} cls="eimg" />
      <div className="body">
        <span className="w">
          {showDate ? `${fmtShort(e.next_on)} · ` : ""}
          {to12h(e.starts_at)}
        </span>
        <span className="t">{e.title}</span>
        <span className="kind">
          {showTag ? (
            <span className={`etag ${e.kind}`}>{e.tag}</span>
          ) : (
            <>
              <i className={`kdot ${e.kind}`} />
              {e.kind === "public" ? "Public" : "Activity"}
            </>
          )}{" "}
          · {e.place}
        </span>
      </div>
      <ActionButtons e={e} compact />
    </div>
  );
}

const upcoming = (events: EventRow[], today: string) => events.filter((e) => e.next_on >= today);
const byDate = (a: EventRow, b: EventRow) => a.next_on.localeCompare(b.next_on) || a.starts_at.localeCompare(b.starts_at);
const hostName = (e: EventRow) => (e.kind === "public" ? (e.host?.venue_name ?? "") : nameOf(e.host));

/* ------------------------------------------------------------ public tab */

export function PublicView() {
  const { data, today, openDetail, me, ui } = useApp();
  const filtering = (k: "public" | "community") => !!(ui.q[k].trim() || ui.tag[k] || ui.range[k]);
  const items = useFiltered(
    "public",
    upcoming(data.events, today).filter((e) => e.kind === "public"),
    (e) => [e.title, e.place, e.tag, hostName(e)].join(" "),
    (e) => e.next_on,
  ).sort(byDate);
  const pg = usePage("public", items);
  const ads = useAds("public");
  return (
    <>
      <div className="tab-head">
        <h1>Public events</h1>
        <p className="tab-desc">Events at bars, clubs and venues around Taipei. Book tickets or just say you’re going.</p>
      </div>
      <Toolbar k="public" />
      <div className="list">
        {!items.length && (filtering("public") ? <NoResults /> : <div className="empty">No public events yet. Bars, clubs and venues list theirs here.</div>)}
        <PageCards page={pg.page} dir={pg.dir}>
          {withAds(pg.shown, ads, (e) => (
          <article key={e.id} className="card has-img" onClick={() => openDetail(e.id)} {...openable(() => openDetail(e.id), e.title)}>
            <div className="banner" style={{ backgroundImage: `url("${imageUrl(e.image) ?? "/demo/p0.jpg"}")` }}>
              <Datebox iso={e.next_on} />
            </div>
            <div className="card-top">
              <div className="card-main">
                <h3>{e.title}</h3>
                <div className="sub">
                  {e.place} · {to12h(e.starts_at)}
                </div>
              </div>
            </div>
            <div className="card-foot">
              <span className="price">{e.price_note ?? priceLabel(e.price || (e.tickets.length ? Math.min(...e.tickets.map((t) => t.price)) : 0))}</span>
              <span className="muted">· {e.going_count} going</span>
              <span className="spacer" />
              <ShareButton e={e} />
              <ActionButtons e={e} />
            </div>
          </article>
        ))}
        </PageCards>
        <Pager {...pg} />
        {me.role === "user" && (
          <Link className="promo" href="/venue">
            Run a venue in Taipei? <b>List an event →</b>
          </Link>
        )}
      </div>
    </>
  );
}

/* --------------------------------------------------------- community tab */

export function CommunityView() {
  const { data, today, openDetail, isFull, ui } = useApp();
  const filtering = (k: "public" | "community") => !!(ui.q[k].trim() || ui.tag[k] || ui.range[k]);
  const items = useFiltered(
    "community",
    upcoming(data.events, today).filter((e) => e.kind === "community"),
    (e) => [e.title, e.place, e.tag, hostName(e)].join(" "),
    (e) => e.next_on,
  ).sort(byDate);
  const pg = usePage("community", items);
  const ads = useAds("community");
  return (
    <>
      <div className="tab-head">
        <h1>Activities</h1>
        <p className="tab-desc">Meetups students set up themselves. Join one, or tap + to host your own.</p>
      </div>
      <Toolbar k="community" />
      <div className="list">
        {!items.length && (filtering("community") ? <NoResults /> : <div className="empty">No activities yet. Tap <b>+</b> to start one.</div>)}
        <PageCards page={pg.page} dir={pg.dir}>
          {withAds(pg.shown, ads, (e) => (
          <article key={e.id} className="card" onClick={() => openDetail(e.id)} {...openable(() => openDetail(e.id), e.title)}>
            <div className="card-top">
              <Thumb e={e} cls="thumb" />
              <div className="card-main">
                <div className="when">
                  {fmtShort(e.next_on)} · {to12h(e.starts_at)}
                  {e.repeat !== "none" && ` · ${REPEAT_LABEL[e.repeat]}`}
                </div>
                <h3>{e.title}</h3>
                <div className="sub">{e.place}</div>
              </div>
            </div>
            <div className="card-foot">
              <Avatar name={nameOf(e.host)} color={e.host?.color ?? "#8FC1E3"} avatar={e.host?.avatar} title={nameOf(e.host)} />
              <span className="muted">{isFull(e) ? "Full" : goingText(e)}</span>
              <span className="spacer" />
              <ShareButton e={e} />
              <ActionButtons e={e} />
            </div>
          </article>
        ), true)}
        </PageCards>
        <Pager {...pg} />
      </div>
    </>
  );
}

/* ----------------------------------------------------------- threads tab */

export function lastMsgText(c: ChatSummary | undefined, myId: string, events: EventRow[], itemTitle?: (id: string) => string | undefined) {
  if (!c || !c.last_at) return null;
  const who = c.last_user_id === myId ? "You" : (c.last_user ?? "Someone");
  let what: string;
  if (c.last_kind === "event") what = `posted an event · ${events.find((e) => e.id === c.last_ref_event)?.title ?? "an event"}`;
  else if (c.last_kind === "file") what = `shared ${c.last_file?.name ?? "a file"}`;
  else if (c.last_kind === "image") what = "sent a photo 📷";
  else if (c.last_kind === "deadline") what = `added a deadline · ${(c.last_ref_item && itemTitle?.(c.last_ref_item)) ?? "a deadline"}`;
  else what = c.last_body ?? "";
  return (
    <>
      <b>{who}:</b> {what}
    </>
  );
}

function ThreadRow({ t, mode }: { t: Thread; mode: "mine" | "all" }) {
  const { data, me, openChat, toggleFollow, isPending } = useApp();
  const following = isPending(`follow:${t.id}`);
  const c = data.chats.get(`thread:${t.id}`);
  return (
    <button className="thread" onClick={() => openChat({ type: "thread", id: t.id })}>
      <span className="thread-icon" style={{ background: t.color }}>
        <Ic name={t.icon} size={22} />
      </span>
      <span className="thread-body">
        <span className="thread-name">{t.name}</span>
        <span className="preview">
          {mode === "mine"
            ? (lastMsgText(c, me.id, data.events) ?? "No messages yet. Say hi!")
            : `${t.members.toLocaleString("en-US")} members · ${t.active} active today`}
        </span>
      </span>
      {mode === "mine" ? (
        <div className="side">
          <span className="time">{chatTime(c?.last_at ?? null)}</span>
          {c?.unread ? <span className="badge">{c.unread}</span> : <span style={{ height: 20 }} />}
        </div>
      ) : (
        <span
          className={`follow${t.followed ? " on" : ""}${following ? " busy" : ""}`}
          role="button"
          aria-busy={following}
          tabIndex={0}
          onClick={(e) => {
            e.stopPropagation();
            if (!following) void toggleFollow(t.id);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              e.stopPropagation();
              if (!following) void toggleFollow(t.id);
            }
          }}
        >
          {following ? <span className="spinner" aria-hidden /> : null}
          {following ? (t.followed ? "Leaving" : "Following") : t.followed ? "Following" : "Follow"}
        </span>
      )}
    </button>
  );
}

// A community event's group chat, for Sidequests → Activity chats.
function ActivityChatRow({ e }: { e: EventRow }) {
  const { data, me, openChat } = useApp();
  const c = data.chats.get(`event:${e.id}`);
  return (
    <button className="thread" onClick={() => openChat({ type: "event", id: e.id })}>
      <Thumb e={e} cls="thread-icon" />
      <span className="thread-body">
        <span className="thread-name">{e.title}</span>
        <span className="preview">{lastMsgText(c, me.id, data.events) ?? `${fmtShort(e.next_on)} · No messages yet. Say hi!`}</span>
      </span>
      <div className="side">
        <span className="time">{chatTime(c?.last_at ?? null)}</span>
        {c?.unread ? <span className="badge">{c.unread}</span> : <span style={{ height: 20 }} />}
      </div>
    </button>
  );
}

export function ThreadsView() {
  const { data, ui, setUi } = useApp();
  const seg = ui.threadSeg;
  const followed = data.threads.filter((t) => t.followed);
  const unread = followed.filter((t) => data.chats.get(`thread:${t.id}`)?.unread).length;
  const explore = useFiltered("threads", data.threads, (t) => [t.name, t.tag].join(" ")).sort((a, b) => b.active - a.active || b.members - a.members);
  const mine = followed
    .slice()
    .sort((a, b) => {
      const ca = data.chats.get(`thread:${a.id}`);
      const cb = data.chats.get(`thread:${b.id}`);
      return Number(!!cb?.unread) - Number(!!ca?.unread) || (cb?.last_at ?? "").localeCompare(ca?.last_at ?? "");
    });

  // Community events whose chat I'm in (going or hosting): unread first,
  // then the latest message, then the ones coming up soonest.
  const activities = data.events
    .filter((e) => e.kind === "community" && data.chats.has(`event:${e.id}`))
    .sort((a, b) => {
      const ca = data.chats.get(`event:${a.id}`);
      const cb = data.chats.get(`event:${b.id}`);
      return (
        Number(!!cb?.unread) - Number(!!ca?.unread) ||
        (cb?.last_at ?? "").localeCompare(ca?.last_at ?? "") ||
        (a.next_on ?? "").localeCompare(b.next_on ?? "")
      );
    });
  const activityUnread = activities.reduce((n, e) => n + (data.chats.get(`event:${e.id}`)?.unread ?? 0), 0);

  return (
    <>
      <div className="tab-head">
        <h1>
          Sidequests <small className="h1-sub">(community chats)</small>
        </h1>
        <p className="tab-desc">Group chats around shared interests. Follow one to join in; Activity chats has your activities’ chats.</p>
      </div>
      <div className="seg">
        <button className={seg === "mine" ? "active" : ""} onClick={() => setUi((u) => ({ ...u, threadSeg: "mine" }))}>
          Joined
          <span className="badge count">{followed.length}</span>
          {unread ? <span className="badge">{unread}</span> : null}
        </button>
        <button className={seg === "activities" ? "active" : ""} onClick={() => setUi((u) => ({ ...u, threadSeg: "activities" }))}>
          Activity chats
          {activityUnread ? <span className="badge">{activityUnread}</span> : <span className="badge count">{activities.length}</span>}
        </button>
        <button className={seg === "explore" ? "active" : ""} onClick={() => setUi((u) => ({ ...u, threadSeg: "explore" }))}>
          Explore
          <span className="badge count">{data.threads.length}</span>
        </button>
      </div>
      {seg === "activities" ? (
        <div className="list rows">
          {activities.length === 0 ? (
            <div className="empty">
              No activity chats yet.
              <br />
              Join an activity and its group chat shows up here.
            </div>
          ) : (
            activities.map((e) => <ActivityChatRow key={e.id} e={e} />)
          )}
        </div>
      ) : seg === "explore" ? (
        <>
          <Toolbar k="threads" />
          <div className="list rows">
            <Link className="create-row" href="/new-thread">
              <Ic name="plus" size={18} width={2.4} />
              Start a sidequest
            </Link>
            {explore.length ? explore.map((t) => <ThreadRow key={t.id} t={t} mode="all" />) : <NoResults />}
          </div>
        </>
      ) : (
        <div className="list rows">
          {mine.length === 0 ? (
            <div className="empty">
              You don’t follow any communities yet.
              <br />
              Open <b>Explore</b> and tap <b>Follow</b> on the ones you like.
            </div>
          ) : (
            mine.map((t) => <ThreadRow key={t.id} t={t} mode="mine" />)
          )}
        </div>
      )}
    </>
  );
}

/* --------------------------------------------------------------- my events */

export function MineView() {
  const { data, ui, setUi, today, me } = useApp();
  // "joined": events I'm going to, waiting for or asked to join.
  // "hosting": events I created.
  const f = ui.mineFilter;
  const weekEnd = (() => {
    const t = parse(today);
    const d = new Date(t);
    d.setDate(t.getDate() + ((7 - t.getDay()) % 7));
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  })();
  const hosting = upcoming(data.events, today).filter((e) => e.host_id === me.id);
  const joined = upcoming(data.events, today).filter((e) => e.host_id !== me.id && data.going.has(e.id));
  const mine = (f === "hosting" ? hosting : joined).sort(byDate);
  const week = mine.filter((e) => e.next_on <= weekEnd);
  const later = mine.filter((e) => e.next_on > weekEnd);
  const requests = [...data.requests.values()].reduce((a, n) => a + n, 0);
  const empty =
    f === "hosting" ? (
      <>
        You’re not hosting anything yet.
        <br />
        Tap <b>+</b> to create an event.
      </>
    ) : (
      <>
        You haven’t joined any events yet.
        <br />
        Joined events and their group chats show up here.
      </>
    );
  const row = (e: EventRow) => (
    <div key={e.id} style={{ display: "contents" }}>
      <ERow e={e} />
      {f === "hosting" && data.requests.get(e.id) ? <div className="req-note">{data.requests.get(e.id)} waiting for your answer</div> : null}
    </div>
  );
  return (
    <>
      <div className="tab-head">
        <h1>My events</h1>
        <p className="tab-desc">Everything you joined or host, with its group chat and any join requests.</p>
      </div>
      <div className="seg">
        <button className={f === "joined" ? "active" : ""} onClick={() => setUi((u) => ({ ...u, mineFilter: "joined" }))}>
          Joined{joined.length ? <span className="badge" style={{ background: "var(--ink-3)", color: "var(--paper)" }}>{joined.length}</span> : null}
        </button>
        <button className={f === "hosting" ? "active" : ""} onClick={() => setUi((u) => ({ ...u, mineFilter: "hosting" }))}>
          Hosted by me{requests ? <span className="badge">{requests}</span> : null}
        </button>
      </div>
      <div className="list rows">
        {mine.length === 0 ? (
          <div className="empty">{empty}</div>
        ) : (
          <>
            {week.length > 0 && (
              <>
                <div className="section-label">This week</div>
                {week.map(row)}
              </>
            )}
            {later.length > 0 && (
              <>
                <div className="section-label">Later</div>
                {later.map(row)}
              </>
            )}
          </>
        )}
      </div>
    </>
  );
}
