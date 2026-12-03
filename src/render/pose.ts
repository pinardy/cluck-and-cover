import { type Chicken, type Match } from "../game";
import { REST, RIGS, type Pose } from "./chicken";

// There are no sprite sheets. Every frame, what a bird is doing is turned into a pose for
// Pecking Order's rig: a handful of offsets for the body, head, wing and feet.

/** A pose for a bird in the battle. `moved` is how far it walked since the last frame. */
export function poseOf(b: Chicken, m: Match, tick: number, moved: number): Pose {
  const r = RIGS[b.def.breed];
  const breath = Math.sin(tick * 0.11 + b.id * 2);
  const base: Pose = { ...REST, by: breath * 1.2, hy: -breath * 0.7, rot: 0.05, hx: 2, wing: -0.4 + breath * 0.06, tail: breath * 0.05 };
  const mine = m.active === b.id;

  if (b.hp <= 0) {
    // Seeing stars, about to go.
    return { ...base, rot: 0.3, by: -r.hipY * 0.25, hy: -4 + Math.sin(tick * 0.3) * 2, hrot: 0.4 + Math.sin(tick * 0.3) * 0.2, wing: 0.2, eye: "ko" };
  }

  if (!b.grounded) {
    const thrown = b.hurt > 0 || Math.abs(b.vx) > 2.6;
    if (thrown) {
      // Tumbling through the air, the way it was sent.
      return { ...REST, spin: tick * 0.28 * (b.vx * b.facing >= 0 ? 1 : -1), wing: 1.5 + Math.sin(tick * 0.9) * 0.5, wingExt: 1.3, f1x: 4, f1y: r.leg * 0.3, f2x: -4, f2y: r.leg * 0.5, beak: 0.8, eye: "hurt" };
    }
    const flap = Math.sin(tick * (b.def.breed === "hen" ? 1.5 : 0.8));
    return { ...REST, rot: b.vy > 0 ? -0.08 : 0.1, wing: 1 + flap * 0.55, wingExt: 1.3, f1x: 3, f1y: r.leg * 0.38, f2x: -2, f2y: r.leg * 0.5, tail: 0.2 };
  }

  if (b.hurt > 0) {
    const k = b.hurt / 34;
    return { ...base, rot: -0.3 * k, bx: -3 * k, hx: -4 * k, hrot: -0.3 * k, wing: 0.9 * k, beak: 0.7, eye: "hurt" };
  }

  if (m.phase === "over" && m.winner === b.team) {
    // The winners hop about.
    const hop = Math.abs(Math.sin(tick * 0.17 + b.id));
    return { ...base, by: hop * 12, f1y: hop * 10, f2y: hop * 10, wing: 1.3 + hop * 0.6, wingExt: 1.2, beak: hop > 0.6 ? 0.8 : 0, eye: "happy", hrot: -0.2 };
  }

  if (mine && m.phase === "flight" && m.phaseT < 16) {
    // The throw: the head whips forward along the aim.
    const k = 1 - m.phaseT / 16;
    return { ...base, rot: 0.25 * k, hx: 2 + Math.cos(b.aim) * 10 * k, hy: Math.sin(b.aim) * 8 * k, hrot: -b.aim * 0.6, beak: k, wing: -0.9, wingExt: 1.15, eye: "angry" };
  }

  if (moved > 0.01) {
    const ph = b.stride * 0.42;
    const stride = r.leg * 0.34;
    return {
      ...base, f1x: Math.sin(ph) * stride, f1y: Math.max(0, Math.cos(ph)) * r.leg * 0.2, f2x: -Math.sin(ph) * stride, f2y: Math.max(0, -Math.cos(ph)) * r.leg * 0.2,
      by: Math.abs(Math.sin(ph)) * 1.6, hx: 2 + Math.sin(ph * 2) * 2.6, rot: 0.08,
    };
  }

  if (mine && m.phase === "turn") {
    // Looking where it is aiming; winding up while the power builds.
    const wind = Math.max(0, m.charge);
    return {
      ...base, rot: 0.05 - wind * 0.3, bx: -wind * 4, hx: 2 - wind * 5, hy: -breath * 0.7 + wind * 2, hrot: -b.aim * 0.55,
      wing: -0.4 + wind * 1.9 + (wind > 0 ? Math.sin(tick * 0.9) * 0.08 : 0), wingExt: 1 + wind * 0.25, beak: wind > 0.02 ? 0.25 : 0, eye: "angry",
    };
  }

  // Everyone else waits, and blinks now and then.
  if ((tick + b.id * 53) % 210 < 7) base.eye = "closed";
  return base;
}
