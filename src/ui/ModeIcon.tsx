import type { ReactNode } from "react";
import { chickenById } from "../game";
import { Portrait } from "./Portrait";

// A picture for each way to play, and for the title's small buttons: line drawings in the cream
// of the text with a touch of straw, or one of the birds where a bird says it best.

export type IconName =
  | "campaign" | "quick" | "challenges" | "more"
  | "daily" | "survival" | "road" | "rush" | "raid" | "hill" | "golf"
  | "pass" | "teams" | "ffa" | "tourney" | "online"
  | "practice" | "flock" | "editor" | "replays"
  | "learn" | "rules" | "records" | "settings" | "sound" | "muted" | "lock";

const S = { fill: "none", stroke: "currentColor", strokeWidth: 2.2, strokeLinecap: "round", strokeLinejoin: "round" } as const;
const STRAW = "var(--straw)";

/** The drawings, on a 32-unit square. */
const GLYPHS: Partial<Record<IconName, ReactNode>> = {
  quick: (
    <>
      <path d="M18 5c5 0 9 8 9 14a9 9 0 0 1-18 0c0-6 4-14 9-14z" fill={STRAW} stroke="currentColor" strokeWidth={2.2} />
      <path d="M3 12h5M2 17h5M4 22h4" {...S} />
    </>
  ),
  challenges: (
    <>
      <circle cx="16" cy="16" r="12" {...S} />
      <circle cx="16" cy="16" r="7" {...S} />
      <circle cx="16" cy="16" r="2.6" fill={STRAW} />
    </>
  ),
  more: (
    <>
      <rect x="5" y="5" width="9" height="9" rx="2.5" {...S} />
      <rect x="18" y="5" width="9" height="9" rx="2.5" {...S} />
      <rect x="5" y="18" width="9" height="9" rx="2.5" {...S} />
      <rect x="18" y="18" width="9" height="9" rx="2.5" fill={STRAW} stroke="currentColor" strokeWidth={2.2} />
    </>
  ),
  daily: (
    <>
      <rect x="5" y="7" width="22" height="20" rx="3" {...S} />
      <path d="M5 13h22M11 4v5M21 4v5" {...S} />
      <circle cx="16" cy="20" r="3.4" fill={STRAW} />
    </>
  ),
  survival: (
    <>
      <path d="M4 10c3-3 5-3 8 0s5 3 8 0 5-3 8 0" {...S} />
      <path d="M4 17c3-3 5-3 8 0s5 3 8 0 5-3 8 0" {...S} />
      <path d="M4 24c3-3 5-3 8 0s5 3 8 0 5-3 8 0" {...S} stroke={STRAW} />
    </>
  ),
  road: (
    <>
      <path d="M9 29c0-7 14-6 14-13S11 9 13 3" {...S} />
      <path d="M16 29c0-5 13-5 13-13S20 9 21 3" {...S} opacity={0.5} />
      <circle cx="13" cy="3.5" r="2" fill={STRAW} />
    </>
  ),
  rush: (
    <>
      <path d="M5 24l-1-14 7 6 5-9 5 9 7-6-1 14z" fill={STRAW} stroke="currentColor" strokeWidth={2.2} strokeLinejoin="round" />
      <path d="M6 28h20" {...S} />
    </>
  ),
  hill: (
    <>
      <path d="M2 28c5-11 9-15 14-15s9 4 14 15" {...S} />
      <path d="M16 13V3" {...S} />
      <path d="M16 3.5l8 3-8 3z" fill={STRAW} />
    </>
  ),
  golf: (
    <>
      <ellipse cx="16" cy="26" rx="10" ry="3" {...S} />
      <path d="M13 25V4" {...S} />
      <path d="M13 4.5l11 4-11 4z" fill={STRAW} />
    </>
  ),
  pass: (
    <>
      <rect x="10" y="4" width="12" height="22" rx="3" {...S} />
      <path d="M3 13c0-4 3-6 6-6M29 19c0 4-3 6-6 6" {...S} stroke={STRAW} />
      <path d="M6 4l3 3-3 3M26 28l-3-3 3-3" {...S} stroke={STRAW} />
    </>
  ),
  teams: (
    <>
      <circle cx="7" cy="11" r="3.4" fill={STRAW} />
      <circle cx="7" cy="22" r="3.4" fill={STRAW} />
      <circle cx="25" cy="11" r="3.4" {...S} />
      <circle cx="25" cy="22" r="3.4" {...S} />
      <path d="M16 6v20" {...S} strokeDasharray="2 4" />
    </>
  ),
  ffa: (
    <>
      <circle cx="7" cy="7" r="3.2" fill={STRAW} />
      <circle cx="25" cy="7" r="3.2" {...S} />
      <circle cx="7" cy="25" r="3.2" {...S} />
      <circle cx="25" cy="25" r="3.2" {...S} />
      <path d="M11 11l3 3M21 11l-3 3M11 21l3-3M21 21l-3-3" {...S} />
    </>
  ),
  tourney: (
    <>
      <path d="M3 6h7v7H3M3 19h7v7H3M10 9.5h5v13h-5M15 16h6" {...S} />
      <path d="M21 11h8v10h-8z" fill={STRAW} stroke="currentColor" strokeWidth={2.2} strokeLinejoin="round" />
    </>
  ),
  online: (
    <>
      <path d="M4 13a17 17 0 0 1 24 0M8 18a11 11 0 0 1 16 0M12 23a5 5 0 0 1 8 0" {...S} />
      <circle cx="16" cy="27" r="2.2" fill={STRAW} />
    </>
  ),
  practice: (
    <>
      <path d="M4 26C7 12 15 6 22 10" {...S} strokeDasharray="1 4" />
      <path d="M22 22l6 6M28 22l-6 6" {...S} stroke={STRAW} />
      <circle cx="4.5" cy="26" r="2.4" fill="currentColor" />
    </>
  ),
  editor: (
    <>
      <path d="M2 28c4-5 8-5 11-2s7 2 10-1" {...S} opacity={0.6} />
      <path d="M20 4l7 7-12 12H8v-7z" fill={STRAW} stroke="currentColor" strokeWidth={2.2} strokeLinejoin="round" />
    </>
  ),
  replays: (
    <>
      <rect x="3" y="6" width="26" height="20" rx="4" {...S} />
      <path d="M13 11v10l9-5z" fill={STRAW} />
    </>
  ),
  learn: (
    <>
      <path d="M16 9c-3-3-8-3-12-2v18c4-1 9-1 12 2 3-3 8-3 12-2V7c-4-1-9-1-12 2z" {...S} />
      <path d="M16 9v18" {...S} stroke={STRAW} />
    </>
  ),
  rules: (
    <>
      <circle cx="16" cy="16" r="12" {...S} />
      <path d="M12 12.5a4 4 0 1 1 5.5 3.7c-1 .5-1.5 1.2-1.5 2.3v.5" {...S} />
      <circle cx="16" cy="23" r="1.6" fill="currentColor" />
    </>
  ),
  records: (
    <>
      <path d="M9 4h14v8a7 7 0 0 1-14 0z" fill={STRAW} stroke="currentColor" strokeWidth={2.2} strokeLinejoin="round" />
      <path d="M9 7H4c0 5 2 7 5 7M23 7h5c0 5-2 7-5 7M16 19v5M10 28h12" {...S} />
    </>
  ),
  settings: (
    <>
      <circle cx="16" cy="16" r="4.5" {...S} />
      <path
        d="M16 3v4M16 25v4M3 16h4M25 16h4M6.8 6.8l2.8 2.8M22.4 22.4l2.8 2.8M6.8 25.2l2.8-2.8M22.4 9.6l2.8-2.8"
        {...S}
        strokeWidth={3}
      />
    </>
  ),
  sound: (
    <>
      <path d="M5 12h5l6-6v20l-6-6H5z" fill="currentColor" />
      <path d="M21 11a6 6 0 0 1 0 10M25 7a11 11 0 0 1 0 18" {...S} />
    </>
  ),
  muted: (
    <>
      <path d="M5 12h5l6-6v20l-6-6H5z" fill="currentColor" />
      <path d="M21 12l7 8M28 12l-7 8" {...S} />
    </>
  ),
  lock: (
    <>
      <rect x="7" y="14" width="18" height="14" rx="3" fill="currentColor" />
      <path d="M11 14V10a5 5 0 0 1 10 0v4" {...S} strokeWidth={2.6} />
    </>
  ),
};

/** Ways to play that are best shown by a bird. */
const BIRDS: Partial<Record<IconName, string>> = { campaign: "oldspur", raid: "gobbler" };

export function ModeIcon({ name, size = 36, bird }: { name: IconName; size?: number; /** For "flock": whose face to show. */ bird?: string }) {
  const who = name === "flock" ? (bird ?? "henrietta") : BIRDS[name];
  if (who) {
    return (
      <span className="mode-icon bird-icon" style={{ width: size, height: size }} aria-hidden="true">
        <Portrait def={chickenById(who)} size={Math.round(size * 1.6)} />
      </span>
    );
  }
  return (
    <svg className="mode-icon" viewBox="0 0 32 32" width={size} height={size} aria-hidden="true">
      {GLYPHS[name]}
    </svg>
  );
}
