import type { Chicken, ChickenDef, ItemId } from "./types";

/** No items at all. */
export const noItems = (): Record<ItemId, number> => ({ boost: 0, nest: 0, plank: 0, twine: 0, shovel: 0, decoy: 0 });

/** A fresh bird, standing at (x, y). Shared by the start of a battle and by eggs that hatch. */
export function makeBird(
  id: number, def: ChickenDef, team: number, x: number, y: number,
  o: { hp: number; maxHp: number; ammo: number; items: Record<ItemId, number>; facing: 1 | -1; delay: number },
): Chicken {
  return {
    id, def, team, x, y, vx: 0, vy: 0, grounded: true,
    facing: o.facing, hp: o.hp, maxHp: o.maxHp, alive: true, aim: 0.7, lastPower: -1, ammo: o.ammo,
    items: o.items, shield: false, glide: false, raging: false, delay: o.delay,
    flaps: 0, hurt: 0, rest: 0, fallSpeed: 0, stride: 0, tally: 0, outBy: "", lastHit: -1, mark: null,
    stats: { dealt: 0, taken: 0, outs: 0, best: 0, eggs: 0, sigs: 0 },
    fury: 0, braced: false, bump: 0, swim: -1, laid: false, rope: null, dizzy: 0, frozen: false, sticky: 0, soaked: 0, duster: 0,
  };
}
