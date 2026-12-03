// The small pieces of the battle screen: control keys, icons and the tutorial's coaching card.
import { type ReactNode } from "react";
import { Hint } from "../Hint";
import { type Coaching } from "../tutorial";

/** A hop: up off the ground, over, and down again. */
export function JumpIcon() {
  return (
    <svg className="key-icon" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <path d="M2.5 21H21.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" opacity="0.45" />
      <circle cx="5" cy="17.5" r="1.9" fill="currentColor" />
      <path d="M5 17.5C6 3.5 16 3.5 18.6 14.6" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
      <path d="M14.2 12.6L18.8 15.4L21 10.6" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** An egg on its way, with the path it has flown behind it. */
export function ThrowIcon() {
  return (
    <svg className="key-icon" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <path d="M2.5 21Q3.5 14.5 8.5 11.5" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
      <path d="M7.5 21.5Q8.5 18 11.5 16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" opacity="0.55" />
      <ellipse cx="16" cy="8" rx="5" ry="6.3" transform="rotate(38 16 8)" fill="currentColor" />
    </svg>
  );
}

export function Arrow({ dir }: { dir: "left" | "right" | "up" | "down" }) {
  const turn = { left: 180, right: 0, up: -90, down: 90 }[dir];
  return (
    <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true" style={{ transform: `rotate(${turn}deg)` }}>
      <path d="M6 3 L15 10 L6 17 Z" />
    </svg>
  );
}

export function CornIcon() {
  return (
    <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
      <path d="M10 2 C14 4 14 13 10 18 C6 13 6 4 10 2 Z" fill="#f0c24f" stroke="#2a1a10" strokeWidth="1.2" />
      <path d="M8 7 H12 M7.6 10 H12.4 M8 13 H12" stroke="#c9902a" strokeWidth="1.1" />
      <path d="M10 18 C6 16 4 12 5 9 M10 18 C14 16 16 12 15 9" fill="none" stroke="#7fae5a" strokeWidth="1.6" />
    </svg>
  );
}

interface KeyProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  /** The keyboard key that does the same thing, shown on the button where there is a keyboard. */
  k: string;
  wide?: boolean;
  fire?: boolean;
  /** "glow" while the tutorial is pointing at this button. */
  lit?: string;
  /** Extra classes: which half of a joined pair this key is, and whether it aims. */
  cls?: string;
  children: ReactNode;
}

export function Key({ label, k, wide, fire, lit = "", cls = "", children, ...rest }: KeyProps) {
  return (
    <button className={`key ${wide ? "wide" : ""} ${fire ? "throw" : ""} ${cls} ${lit}`} aria-label={label} title={label} {...rest}>
      {children}
      <kbd>{k}</kbd>
    </button>
  );
}

interface CoachProps {
  coach: Coaching;
  touch: boolean;
  cardRef: React.RefObject<HTMLDivElement>;
  onTouch(touch: boolean): void;
  onPlay?(): void;
  onAgain(): void;
  onExit?(): void;
}

/** The tutorial's card: what to do now, and how to do it on the device in the player's hands. */
export function Coach({ coach, touch, cardRef, onTouch, onPlay, onAgain, onExit }: CoachProps) {
  const { lesson, ended } = coach;
  const last = lesson.id === "done";
  const title = ended === "won" ? "The scarecrow is down" : ended === "lost" ? "Henrietta is out" : lesson.title;
  const body =
    ended === "won" ? "That is everything you need. Go and find a real fight."
    : ended === "lost" ? "Your own blasts hurt you too, and so does the pond. Have another go."
    : lesson.body;
  const how = touch ? lesson.touch : lesson.keys;
  return (
    <div className="coach" ref={cardRef} data-passed={coach.passed ? "" : undefined} role="status" aria-live="polite">
      <div className="coach-head">
        <span>{ended ? "Tutorial" : `Step ${coach.step} of ${coach.steps}`}</span>
        {!last && onExit && <button className="link" onClick={onExit}>Leave the tutorial</button>}
      </div>
      <h3>
        {title}
        {coach.passed && <span className="tick" aria-label="Done"> ✓</span>}
      </h3>
      <p>{body}</p>
      {!ended && how && (
        <p className="how">
          <span className="how-on">{touch ? "On a touch screen" : "On a keyboard"}</span>
          <span><Hint text={how} touch={touch} /></span>
          <button className="link" onClick={() => onTouch(!touch)}>{touch ? "Show the keyboard instead" : "Show touch instead"}</button>
        </p>
      )}
      {!ended && !last && coach.note && <p className="note">{coach.note}</p>}
      {last && (
        <div className="actions">
          {ended === "lost" ? <button onClick={onAgain}>Start again</button> : onPlay && <button onClick={onPlay}>Play the CPU</button>}
          {onExit && <button className="ghost" onClick={onExit}>Menu</button>}
        </div>
      )}
    </div>
  );
}
