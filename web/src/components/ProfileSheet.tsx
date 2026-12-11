"use client";

import { useEffect, useState } from "react";
import { useApp } from "@/components/AppShell";
import { Avatar } from "@/components/Avatar";
import { Ic } from "@/components/Icons";
import { fmtShort } from "@/lib/format";
import { nameOf, type Prompt } from "@/lib/types";

type Person = {
  id: string;
  username: string | null;
  display_name: string | null;
  tag: string | null;
  color: string;
  avatar: string | null;
  role: string;
  venue_name: string | null;
  prompts: Prompt[];
  created_at: string;
};
type Hosted = { id: string; title: string; tag: string; starts_on: string };

// Someone's profile: who they are, their answers and the activities they've
// hosted, so people know who they're meeting.
export function ProfileSheet({ id, onClose }: { id: string; onClose: () => void }) {
  const { data, me, today, openDetail } = useApp();
  const [person, setPerson] = useState<Person | null>(null);
  const [hosted, setHosted] = useState<Hosted[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void Promise.all([
      data.supabase.from("profiles").select("id, username, display_name, tag, color, avatar, role, venue_name, prompts, created_at").eq("id", id).single(),
      data.supabase.from("events").select("id, title, tag, starts_on").eq("host_id", id).eq("kind", "community").order("starts_on", { ascending: false }).limit(30),
    ]).then(([p, ev]) => {
      if (cancelled) return;
      if (p.error) return setError("Couldn’t load this profile.");
      setPerson(p.data as Person);
      setHosted((ev.data ?? []) as Hosted[]);
    });
    return () => {
      cancelled = true;
    };
  }, [data.supabase, id]);

  const upcoming = hosted.filter((e) => e.starts_on >= today).reverse();
  const past = hosted.filter((e) => e.starts_on < today);
  const since = person ? new Date(person.created_at).toLocaleDateString("en-GB", { month: "long", year: "numeric" }) : "";
  const row = (e: Hosted) => {
    const known = data.events.some((x) => x.id === e.id);
    const body = (
      <>
        <span className="ph-date">{fmtShort(e.starts_on)}</span>
        <span className="ph-title">{e.title}</span>
        <span className="etag community">{e.tag}</span>
      </>
    );
    return known ? (
      <button
        key={e.id}
        type="button"
        className="ph-row"
        onClick={() => {
          onClose();
          openDetail(e.id);
        }}
      >
        {body}
      </button>
    ) : (
      <div key={e.id} className="ph-row">
        {body}
      </div>
    );
  };

  return (
    <div className="sheet profile-sheet" role="dialog" aria-label="Profile">
      <div className="sheet-head">
        <b />
        <button type="button" className="icon-btn" aria-label="Close" onClick={onClose}>
          <Ic name="x" size={20} width={2.2} />
        </button>
      </div>
      {error && <p className="error">{error}</p>}
      {!person && !error && (
        <div className="empty" style={{ padding: "30px 0" }}>
          <span className="spinner" aria-hidden />
        </div>
      )}
      {person && (
        <>
          <div className="ph-top">
            <Avatar name={nameOf(person)} color={person.color} avatar={person.avatar} size={84} />
            <h2>{person.role === "venue" && person.venue_name ? person.venue_name : nameOf(person)}</h2>
            {person.tag && <span className="ph-tag">{person.tag}</span>}
            <span className="ph-since">
              On SideQuest since {since}
              {person.id === me.id && " · This is you"}
            </span>
          </div>
          {person.prompts.length > 0 ? (
            <div className="ph-prompts">
              {person.prompts.map((p) => (
                <div key={p.q} className="ph-prompt">
                  <small>{p.q}</small>
                  <p>{p.a}</p>
                </div>
              ))}
            </div>
          ) : (
            <p className="hint" style={{ textAlign: "center" }}>
              {person.id === me.id ? "Add a few answers in Your profile so people get to know you." : "No answers yet."}
            </p>
          )}
          <div className="ph-section">
            <h4>Hosted · {hosted.length}</h4>
            {hosted.length === 0 && <p className="hint">Hasn’t hosted an activity yet.</p>}
            {upcoming.length > 0 && <span className="ph-sub">Coming up</span>}
            {upcoming.map(row)}
            {past.length > 0 && <span className="ph-sub">Past</span>}
            {past.map(row)}
          </div>
        </>
      )}
    </div>
  );
}
