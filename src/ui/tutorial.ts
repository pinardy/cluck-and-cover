import { BODY, DEFAULT_RULES, TRAINING, TRAINING_MARKS, groundBelow, type Chicken, type GameEvent, type Match, type Setup, type WeaponId } from "../game";

// The tutorial is a real battle in the training yard against a scarecrow that never throws
// anything back. A list of lessons is laid over it: each one says what to do, lights up the
// buttons that do it, and waits until the player has done it.

/** Which controls a lesson lights up. */
export type Glow = "left" | "right" | "jump" | "up" | "down" | "fire" | "signature" | "bird" | "field" | "brace" | "spin" | "twine" | "duster" | "corn" | "lay" | "shovel" | "decoy";

/** What the player may do during a lesson. Everything not yet taught is switched off, so nothing happens by accident. */
export interface Allow {
  move: boolean;
  jump: boolean;
  aim: boolean;
  fire: boolean;
  weapon: boolean;
  /** Brace, spin and twine: the advanced lessons' moves. */
  extra?: boolean;
}

interface Lesson {
  id: "look" | "walk" | "jump" | "aim" | "throw" | "hit" | "wind" | "signature" | "done" | "brace" | "spin" | "twine" | "fury" | "duster" | "corn" | "lay" | "nest" | "near" | "sling" | "inspect" | "fog" | "shovel" | "decoy" | "honey" | "frost" | "swap" | "graduate";
  title: string;
  body: string;
  /** How to do it on a keyboard and on a touch screen. Anything in [square brackets] is drawn as a key or a button. */
  keys: string;
  touch: string;
  glow: Glow[];
  allow: Allow;
}

const only = (...on: (keyof Allow)[]): Allow => ({ move: on.includes("move"), jump: on.includes("jump"), aim: on.includes("aim"), fire: on.includes("fire"), weapon: on.includes("weapon") });

export const LESSONS: readonly Lesson[] = [
  {
    id: "look", title: "Have a look around",
    body: "This is Henrietta, and the scarecrow across the yard is her target. Slide the view over to it.",
    keys: "Drag the field with the mouse. The wheel zooms.",
    touch: "Drag the field with one finger. Pinch to zoom.",
    glow: ["field"], allow: only(),
  },
  {
    id: "walk", title: "Walk to the flag",
    body: "The green bar over the walk buttons is how far a bird can still go this turn.",
    keys: "Hold [A] or [D], or [←] and [→].",
    touch: "Hold [◀] or [▶].",
    glow: ["left", "right"], allow: only("move"),
  },
  {
    id: "jump", title: "Jump onto the hay bale",
    body: "A jump goes the way the bird is facing. Hens can flap once in mid-air: jump again on the way up.",
    keys: "Press [Enter].",
    touch: "Tap [Jump].",
    glow: ["jump"], allow: only("move", "jump"),
  },
  {
    id: "aim", title: "Aim up at about 45°",
    body: "The dotted line is where the shot will leave, and the number beside it is the angle. Face the scarecrow and hold it between 40° and 55°.",
    keys: "Hold [W] or [S], or [↑] and [↓]. You can also drag from Henrietta with the mouse.",
    touch: "Drag from Henrietta, or tap where you want to point. [▲] and [▼] make small changes.",
    glow: ["up", "down", "bird"], allow: only("move", "jump", "aim"),
  },
  {
    id: "throw", title: "Throw an egg",
    body: "Hold to build power and let go to throw. The longer you hold, the further it goes. You get one throw a turn, and then three seconds to walk clear while it flies: the clock turns green.",
    keys: "Hold [Space], then let go.",
    touch: "Hold [Throw], then let go.",
    glow: ["fire"], allow: only("move", "jump", "aim", "fire"),
  },
  {
    id: "hit", title: "Hit the scarecrow",
    body: "The faint dots show where your last egg flew, and the mark on the power bar is how hard you threw it. Change the angle or the power a little and throw again.",
    keys: "Aim with [W] [S], throw with [Space].",
    touch: "Drag from Henrietta to aim, hold [Throw] to throw.",
    glow: ["fire"], allow: only("move", "jump", "aim", "fire"),
  },
  {
    id: "wind", title: "Now with some wind",
    body: "The arrows beside Henrietta’s health, and at the top of the screen, show the wind. It pushes a shot sideways all the way there. This one is blowing against you, so the same throw will fall short. Hit the scarecrow again.",
    keys: "Aim with [W] [S], throw with [Space].",
    touch: "Drag from Henrietta to aim, hold [Throw] to throw.",
    glow: ["fire"], allow: only("move", "jump", "aim", "fire"),
  },
  {
    id: "signature", title: "Try a signature shot",
    body: "Every bird has a few shots of its own beside the egg. Henrietta’s is Sunday brunch: three eggs at once. The number on its button is how many are left.",
    keys: "Press [Q] to swap shots, then throw.",
    touch: "Tap [Sunday brunch], then throw.",
    glow: ["signature", "fire"], allow: only("move", "jump", "aim", "fire", "weapon"),
  },
  {
    id: "done", title: "That is all there is to it",
    body: "Every blast digs the ground, a long fall hurts, and anything that goes in the pond is gone. Henrietta now has one of each item, over the shot buttons: a wing boost for a big leap, a nest that takes a hit, and a plank to bridge a gap. Try them, finish the scarecrow off, or go and find a real fight.",
    keys: "", touch: "", glow: [],
    allow: only("move", "jump", "aim", "fire", "weapon"),
  },
];

const all: Allow = { move: true, jump: true, aim: true, fire: true, weapon: true, extra: true };

/** The advanced lessons: the moves beyond throwing. */
export const ADVANCED: readonly Lesson[] = [
  {
    id: "brace", title: "Dig in",
    body: "Instead of throwing, a bird can brace: until its next turn it takes half damage and cannot be shoved. It ends the turn, so it is for when there is nothing good to throw at.",
    keys: "Press [G].", touch: "Tap [Brace].", glow: ["brace"], allow: all,
  },
  {
    id: "spin", title: "Put some spin on it",
    body: "Backspin holds a shot up and stops a bouncing one dead; topspin dips it and runs it on. Pick a spin, then throw.",
    keys: "Press [Z] to change the spin, then throw with [Space].", touch: "Tap [Spin] beside the power bar, then hold [Throw].", glow: ["spin", "fire"], allow: all,
  },
  {
    id: "twine", title: "Swing on some twine",
    body: "Aim at the ground above or ahead: the little hook shows where the twine will catch. Use it, swing with the walk buttons, climb with aim, and let go with jump.",
    keys: "Aim, press [6], swing with [A] [D], then [Enter] to let go.", touch: "Aim, tap [Twine], swing with [◀] [▶], then tap [Let go].", glow: ["twine", "up", "jump"], allow: all,
  },
  {
    id: "fury", title: "Let the fury out",
    body: "Damage dealt and taken fills a bird’s fury, along the foot of its signature shot. Henrietta’s is full: her next signature shot goes as a super one. Throw it.",
    keys: "Press [Q] for Sunday brunch, then throw.", touch: "Tap [Super sunday brunch], then hold [Throw].", glow: ["signature", "fire"], allow: all,
  },
  {
    id: "duster", title: "Call in the crop duster",
    body: "Now and then a crate holds a crop duster. Pick it from the shots and hold: the red marks slide out as the power builds. Let go and a plane drops six seed bombs along them.",
    keys: "Press [Q] until Duster is picked, then hold [Space].", touch: "Tap the plane button, then hold [Throw].", glow: ["duster", "fire"], allow: all,
  },
  {
    id: "corn", title: "Spend some corn",
    body: "With the corn rule on, every point of damage your squad does earns a cob of corn. Your corn shows by the items; open the shop to spend it on an item, or two more signature shots. Here is some to spend.",
    keys: "Tap the corn button by the items, then pick something.", touch: "Tap the corn button by the items, then pick something.", glow: ["corn"], allow: all,
  },
  {
    id: "lay", title: "Lay an egg",
    body: "Once a battle, Henrietta can lay an egg instead of throwing. A couple of rounds later it hatches into a chick that fights for her squad. Smash the other side’s before it hatches.",
    keys: "Press [L].", touch: "Tap [Lay].", glow: ["lay"], allow: all,
  },
  {
    id: "nest", title: "Smash the nest egg",
    body: "With the nest eggs rule on, each squad guards a big egg at its own end. Smash a squad’s nest egg and the whole squad is out. The scarecrow’s is the one with the blue ribbon, and it is cracked already.",
    keys: "Throw at the nest egg with [Space].", touch: "Hold [Throw], aimed at the nest egg.", glow: ["fire"], allow: all,
  },
  {
    id: "near", title: "Near misses count",
    body: "A blast that lands just short of a bird still shoves it, and fills a little of the thrower’s fury. Land one just short of the scarecrow.",
    keys: "Throw with [Space], a little short.", touch: "Hold [Throw], a little short.", glow: ["fire"], allow: all,
  },
  {
    id: "sling", title: "Pull back and let go",
    body: "Slingshot aiming (switch it on for good in Settings) throws in one movement: drag back from Henrietta, away from where the egg should go, and let go. The further you pull, the harder it goes. It is on for this lesson.",
    keys: "Drag back from Henrietta with the mouse, and let go.", touch: "Drag back from Henrietta, and let go.", glow: ["bird"], allow: all,
  },
  {
    id: "inspect", title: "Look closer",
    body: "Hold on any bird to see it close up: health, shots and fury left, items and perks. The strip at the top is the whole field, small: tap it to look there.",
    keys: "Hold the mouse button down on the scarecrow.", touch: "Hold a finger on the scarecrow.", glow: ["field"], allow: all,
  },
  {
    id: "fog", title: "Through the fog",
    body: "In fog you only see birds near your own, or one that has just given itself away. The scarecrow is out there somewhere: throw where it was, and a blast near it shows it up for a round.",
    keys: "Throw towards the scarecrow with [Space].", touch: "Hold [Throw], towards the scarecrow.", glow: ["fire"], allow: all,
  },
  {
    id: "shovel", title: "Dig a foxhole",
    body: "A shovel digs a hole right where the bird stands, and drops it in: low down, a blast has to land close to reach it. It ends the turn.",
    keys: "Press [7].", touch: "Tap [Shovel] over the shot buttons.", glow: ["shovel"], allow: all,
  },
  {
    id: "decoy", title: "Put up a scarecrow",
    body: "A scarecrow of your own stands in front of the bird and soaks up shots: a hit on it does no harm to anyone, and the other side’s birds may well waste a throw on it. It costs no turn.",
    keys: "Face the way it should go, and press [8].", touch: "Face the way it should go, and tap [Scarecrow].", glow: ["decoy"], allow: all,
  },
  {
    id: "honey", title: "Honey on the boots",
    body: "Clover throws a honey pot. Anyone it splats is stuck on their next turn: half the walk, and no jumping. Henrietta has borrowed one; splat the scarecrow.",
    keys: "Press [Q] for Honey pot, then throw.", touch: "Tap [Honey pot], then hold [Throw].", glow: ["signature", "fire"], allow: all,
  },
  {
    id: "frost", title: "A cold snap",
    body: "Clover’s other shot freezes everyone it reaches solid: on their next turn they cannot walk or jump. It puts fires out too. Freeze the scarecrow.",
    keys: "Press [Q] for Cold snap, then throw.", touch: "Tap [Cold snap], then hold [Throw].", glow: ["signature", "fire"], allow: all,
  },
  {
    id: "swap", title: "Switcheroo",
    body: "Scramble’s shot swaps the thrower with the bird nearest where it lands, or, if nobody is near, takes the thrower there. Swap a bird onto the edge of the pond and it is yours. Swap places with the scarecrow.",
    keys: "Press [Q] for Switcheroo, then throw it near the scarecrow.", touch: "Tap [Switcheroo], then hold [Throw] towards the scarecrow.", glow: ["signature", "fire"], allow: all,
  },
  {
    id: "graduate", title: "That is the lot",
    body: "Two more for real battles: hit a bird that one of your squad hit on its last go for a combo, a quarter more damage; and from level 2 in Your flock, each bird can take a second signature shot. Finish the scarecrow off, or go and use it all in a real fight. Rules and controls, in the pause menu, has the rest.",
    keys: "", touch: "", glow: [], allow: all,
  },
];

/** Lessons that lend Henrietta another bird's signature shot. */
const BORROWED: Partial<Record<Lesson["id"], WeaponId>> = { honey: "honey", frost: "frost", swap: "swap" };

/** The advanced lessons' battle: the training yard, Henrietta with twine and a crop duster. */
export function advancedSetup(): Setup {
  const base = tutorialSetup();
  return { ...base, items: [{ twine: 2 }, {}], dusters: [1, 0], ammo: [[4], [0]], rules: { ...base.rules, corn: true, nestEggs: true } };
}

export function tutorialSetup(): Setup {
  return {
    mapId: TRAINING.id,
    seed: 1,
    teams: [["henrietta"], ["scarecrow"]],
    at: [[TRAINING_MARKS.start], [TRAINING_MARKS.target]],
    rules: { ...DEFAULT_RULES, turnSeconds: 0, suddenDeath: 9999, crateEvery: 0 },
    items: [{}, {}],
  };
}

/** What the coach's card shows. */
export interface Coaching {
  step: number;
  steps: number;
  lesson: Lesson;
  /** A word on the last throw. */
  note: string;
  /** The lesson has just been done; the next is on its way. */
  passed: boolean;
  /** Set once the battle is over, one way or the other. */
  ended: "" | "won" | "lost";
}

export class Tutor {
  private index = 0;
  private cheer = 0;
  private note = "";
  private looked = 0;
  private held = 0;
  private throws = 0;
  /** Damage the scarecrow had taken when the lesson began. */
  private mark = 0;
  private judged = false;
  private ended: Coaching["ended"] = "";
  private kitted = false;
  /** Things the battle screen has seen the player do: open a bird's card, throw with the slingshot. */
  private noticed = new Set<"inspect" | "sling">();
  /** The weather before the fog lesson, to put back after it. */
  private weather: Match["rules"]["weather"] | null = null;
  /** Henrietta as she was, before any lesson lent her another bird's shot. */
  private own: Chicken["def"] | null = null;
  /** Where the flag stands, for the renderer. */
  readonly flag: { x: number; y: number };

  private readonly lessons: readonly Lesson[];

  constructor(m: Match, lessons: readonly Lesson[] = LESSONS) {
    this.lessons = lessons;
    this.flag = { x: TRAINING_MARKS.flag, y: groundBelow(m.terrain, TRAINING_MARKS.flag, 0) };
    // Henrietta starts with her beak nearly level, so that aiming is something the player has to do.
    m.birds[0].aim = 0.2;
  }

  get lesson(): Lesson {
    return this.lessons[this.index];
  }

  get coaching(): Coaching {
    return { step: this.index + 1, steps: this.lessons.length, lesson: this.lesson, note: this.note, passed: this.cheer > 0, ended: this.ended };
  }

  /** The battle screen saw the player do something a lesson asks for. */
  notice(what: "inspect" | "sling") {
    this.noticed.add(what);
  }

  /** The player moved the view by this many world units (or zoomed, which counts for plenty). */
  sawAround(amount: number) {
    this.looked += amount;
  }

  /** The wind each lesson is taught in: none, until the lesson about it. */
  private wind(): number {
    const at = this.lessons.findIndex((l) => l.id === "wind");
    if (at < 0) return 0;
    return this.index < at ? 0 : this.index === at ? -0.6 : 0.3;
  }

  private begin(m: Match) {
    this.note = "";
    this.throws = 0;
    this.held = 0;
    this.mark = m.birds[1].stats.taken;
    this.noticed.clear();
    // The lessons on Clover's and Scramble's shots lend Henrietta theirs, and give her own back after.
    const me = m.birds[0];
    const lent = BORROWED[this.lesson.id];
    this.own ??= me.def;
    me.def = lent ? { ...this.own, signature: lent } : this.own;
    // The fog lesson brings the fog in, and takes it away again after.
    if (this.lesson.id === "fog" && this.weather === null) {
      this.weather = m.rules.weather;
      m.rules = { ...m.rules, weather: "fog" };
      m.spotted[m.birds[1].id] = -1;
    } else if (this.lesson.id !== "fog" && this.weather !== null) {
      m.rules = { ...m.rules, weather: this.weather };
      this.weather = null;
    }
  }

  /** Call after every engine tick. Returns true when the card needs redrawing. */
  update(m: Match, events: GameEvent[]): boolean {
    const me = m.birds[0];
    const dummy = m.birds[1];
    const before = JSON.stringify(this.coaching);
    const id = this.lesson.id;
    const myTurn = m.phase === "turn" && m.active === me.id;
    // The advanced lessons keep the scarecrow up, whatever is thrown at it, until the nest egg lesson.
    if (this.lessons !== LESSONS && id !== "nest" && dummy.alive && dummy.hp < 40) dummy.hp = dummy.maxHp;

    // The yard is kept the way the lesson needs it. These are the only places the tutorial reaches into the battle.
    if (myTurn && !m.fired) {
      this.judged = false;
      m.wind = this.wind();
      if ((id === "walk" || id === "jump") && m.stamina < 40) m.stamina = me.def.stamina;
      if (id === "signature" && me.ammo === 0) me.ammo = 1;
      // The advanced lessons keep Henrietta stocked with what each one needs.
      if (id === "twine" && me.items.twine === 0) me.items.twine = 1;
      if (id === "fury") {
        me.fury = 100;
        if (me.ammo === 0) me.ammo = 1;
      }
      if (id === "duster" && me.duster === 0) me.duster = 1;
      if (id === "shovel" && me.items.shovel === 0) me.items.shovel = 1;
      if (id === "decoy" && me.items.decoy === 0) me.items.decoy = 1;
      if ((id === "honey" || id === "frost" || id === "swap") && me.ammo === 0) me.ammo = 1;
      if (id === "corn" && m.corn[me.team] < 60) m.corn[me.team] = 120;
      if (id === "nest") {
        const egg = m.eggs.find((e) => e.kind === "nest" && e.team === dummy.team && e.alive);
        if (egg && egg.hp > 12) egg.hp = 12;
      }
      // The last lesson hands over one of each item to try.
      if (id === "done" && !this.kitted) {
        this.kitted = true;
        me.items = { boost: 1, nest: 1, plank: 1, twine: 0, shovel: 1, decoy: 1 };
      }
    }

    for (const e of events) {
      if (e.type === "over") {
        this.ended = e.winner === 0 ? "won" : "lost";
        this.index = this.lessons.length - 1;
        this.cheer = 0;
        this.note = "";
      }
      if (e.type === "fire" && e.bird === me.id) {
        if (this.judged) continue;
        this.throws++;
        this.judged = true;
      }
      if (e.type === "boom" && this.judged) {
        // A word on where the first egg of the throw came down.
        this.judged = false;
        const off = e.x - dummy.x;
        const near = Math.hypot(off, e.y - (dummy.y - BODY[dummy.def.breed].centre)) < 60;
        this.note = near ? "A hit." : off < 0 ? "That one fell short. Hold a little longer, or aim nearer 45°." : "That one went long. Let go a little sooner.";
      }
      if (e.type === "splash" && this.judged) {
        this.judged = false;
        this.note = "That one went in the pond. Let go a good deal sooner.";
      }
    }

    if (this.ended) return JSON.stringify(this.coaching) !== before;

    if (this.cheer > 0) {
      if (--this.cheer === 0) {
        this.index = Math.min(this.lessons.length - 1, this.index + 1);
        this.begin(m);
      }
      return JSON.stringify(this.coaching) !== before;
    }

    let passed = false;
    const { flag, bale } = TRAINING_MARKS;
    const hits = dummy.stats.taken > this.mark;
    switch (id) {
      case "look":
        passed = this.looked >= 140;
        break;
      case "walk":
        passed = me.x >= flag - 8;
        break;
      case "jump":
        passed = me.grounded && (me.x > bale[1] + 2 || (me.x >= bale[0] - 2 && me.y < this.flag.y - 12));
        break;
      case "aim": {
        const good = me.facing === 1 && me.aim >= 0.69 && me.aim <= 0.97;
        this.held = good ? this.held + 1 : 0;
        passed = this.held >= 30;
        break;
      }
      case "throw":
        passed = this.throws > 0;
        break;
      case "hit":
        passed = hits;
        break;
      case "wind":
        // Three goes is enough to have felt the wind, hit or miss.
        passed = hits || (this.throws >= 3 && myTurn);
        break;
      case "signature":
        passed = m.phase === "flight" && m.weapon === 1;
        break;
      case "brace":
        passed = events.some((e) => e.type === "brace" && e.bird === me.id);
        break;
      case "spin":
        passed = m.phase === "flight" && m.shots.some((s) => s.owner === me.id && (s.spin ?? 0) !== 0);
        break;
      case "twine":
        passed = events.some((e) => e.type === "letGo" && e.bird === me.id);
        break;
      case "fury":
        passed = m.phase === "flight" && m.shots.some((s) => s.owner === me.id && s.super);
        break;
      case "duster":
        passed = events.some((e) => e.type === "plane");
        break;
      case "corn":
        passed = events.some((e) => e.type === "buy" && e.bird === me.id);
        break;
      case "lay":
        passed = events.some((e) => e.type === "lay" && e.bird === me.id);
        break;
      case "nest":
        passed = events.some((e) => e.type === "eggBroken" && e.kind === "nest" && e.team === dummy.team);
        break;
      case "near":
        // Four goes is enough to have seen what a near miss does, landed or not.
        passed = events.some((e) => e.type === "close" && e.by === me.id) || (this.throws >= 4 && myTurn);
        break;
      case "sling":
        passed = this.noticed.has("sling") && m.phase === "flight";
        break;
      case "inspect":
        passed = this.noticed.has("inspect");
        break;
      case "shovel":
        passed = events.some((e) => e.type === "shovel" && e.bird === me.id);
        break;
      case "decoy":
        passed = events.some((e) => e.type === "decoy" && e.team === me.team);
        break;
      case "honey":
        // Three goes is enough to have seen a splat, landed or not.
        passed = events.some((e) => e.type === "stuck" && e.bird === dummy.id) || (this.throws >= 3 && myTurn);
        break;
      case "frost":
        passed = events.some((e) => e.type === "freeze" && e.bird === dummy.id) || (this.throws >= 3 && myTurn);
        break;
      case "swap":
        passed = events.some((e) => e.type === "swap" && (e.a === me.id || e.b === me.id));
        break;
      case "fog":
        passed = (m.spotted[dummy.id] ?? -1) >= m.turnNo && m.phase !== "turn";
        break;
    }
    if (passed) this.cheer = id === "throw" ? 1 : 50;
    return JSON.stringify(this.coaching) !== before;
  }
}
