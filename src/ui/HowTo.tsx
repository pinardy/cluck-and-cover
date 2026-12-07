import { ROSTER, WEAPONS } from "../game";
import { Hint } from "./Hint";
import { ShotIcon } from "./ShotIcon";

/** Every control, as a key and as a touch. Bracketed parts are drawn as keys or buttons. */
const CONTROLS: [string, string, string][] = [
  ["Walk", "[A] [D] or [←] [→]", "Hold [◀] or [▶]"],
  ["Jump", "[Enter]", "Tap [Jump]"],
  ["Aim", "[W] [S] or [↑] [↓], or drag from your bird with the mouse", "Drag from your bird, or tap where you want to point; [▲] [▼] for small changes"],
  ["Throw", "Hold [Space], let go to throw", "Hold [Throw], let go to throw"],
  ["Change shot", "[Q], or [1] [2]", "Tap the shot’s button"],
  ["Use an item", "[3] wing boost, [4] nest, [5] plank, [6] twine, [7] shovel, [8] scarecrow", "Tap the item over the shot buttons"],
  ["On the twine", "[A] [D] swing, [W] [S] climb or let out, [Enter] let go", "◀ ▶ swing, ▲ ▼ climb, Let go"],
  ["Spin", "[Z] goes round none, top, back", "The Spin button beside the power bar"],
  ["Crop duster", "[Q] round to it, then hold [Space]: longer is further", "Tap Duster, then hold Throw"],
  ["Peck", "[E]", "Tap [Peck] when it lights up"],
  ["Kick", "[R]", "Tap [Kick]"],
  ["Brace (dig in)", "[G]", "Tap [Brace]"],
  ["Lay an egg (Henrietta)", "[L]", "Tap [Lay]"],
  ["Set a bouncing shot’s fuse", "[T] goes round 1 to 5 seconds", "Tap a fuse chip under the shots"],
  ["Spend corn", "—", "Tap the corn button, then what to buy"],
  ["End a retreat early", "[Space]", "Tap “Done, end the turn”"],
  ["Look around", "Drag the field with the mouse", "Drag the field with one finger"],
  ["Zoom", "Mouse wheel, or [+] [−]", "Pinch, or the + and − buttons"],
  ["See the whole field", "[V]", "The corners button"],
  ["Back to your bird", "[C]", "The target button"],
  ["Speed up the CPU", "[F]", "The fast-forward button"],
  ["What a shot does", "Point at its button", "Hold a finger on its button"],
  ["Pause", "[Esc]", "The pause button, or the phone’s back button"],
  ["In a replay", "[N] next turn, [B] back a turn", "The turn buttons, or drag the timeline"],
];

export function HowTo({ onClose }: { onClose(): void }) {
  return (
    <div className="sheet" role="dialog" aria-label="How to play">
      <div className="card howto">
        <div className="card-head">
          <h2>How to play</h2>
          <button className="link" onClick={onClose}>Close</button>
        </div>
        <div className="card-body">
          <p>Squads take turns, one bird at a time. Knock out every bird on the other sides, or put them in the drink.</p>

          <h3>On your turn</h3>
          <ol>
            <li>Walk and jump into place. The bar over the walk buttons is how far this bird can still go.</li>
            <li>Aim. Drag from your bird, tap the field where you want to point, or use the aim buttons for small changes.</li>
            <li>Hold Throw to build power and let go to throw. Faint dots show where this bird’s last shot flew, and the mark on the power bar is how hard it was thrown.</li>
            <li>Retreat. After the throw you have three seconds to walk, jump or boost clear while it flies; the clock turns green and counts them down.</li>
            <li>Or turn on Slingshot aiming in Settings: drag back from your bird and let go. The further you pull, the harder it goes.</li>
            <li>Hold a finger (or the mouse) on any bird to see it close up: health, shots and fury left, items and perks. When it is not your turn to aim, a tap does it.</li>
            <li>The strip at the top is the whole field, small. Tap it to look there. Pause, then What happened, for a turn-by-turn log.</li>
          </ol>
          <p>You get one throw a turn. Watch the wind, shown beside your bird’s health and at the top of the screen: it pushes most shots sideways the whole way there. Arrows at the edge of the screen point to birds you cannot see.</p>

          <h3>Controls</h3>
          <div className="scroll-x">
            <table className="keys">
              <thead>
                <tr><td /><th scope="col">Keyboard and mouse</th><th scope="col">Touch screen</th></tr>
              </thead>
              <tbody>
                {CONTROLS.map(([what, keys, touch]) => (
                  <tr key={what}>
                    <th scope="row">{what}</th>
                    <td><Hint text={keys} touch={false} /></td>
                    <td><Hint text={touch} touch /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p>A gamepad works too: walk with the d-pad or left stick, aim with d-pad up and down or the right stick, A to jump, hold X or the right trigger to throw, B to peck, Y to kick, LB to swap shots, LT to pick an item and RB to use it, Back for the whole field and Start to pause. In the menus, the d-pad moves between buttons, A presses and B goes back.</p>
          <p>The buttons are grouped by colour. The straw keys under <strong>Walk</strong> move the bird, and the bar beside the word is how far it can still go. The cream keys under <strong>Aim</strong> tilt the throw, with the angle shown beside the word. The red key throws: hold it while the power bar fills, and let go.</p>
          <p>The view stays put while you walk and aim. It only scrolls when your bird nears the edge of the screen, and it follows every shot.</p>

          <h3>Instead of throwing</h3>
          <ul>
            <li><strong>Brace:</strong> dig in. Until this bird’s next turn it takes half damage and cannot be shoved, by blasts, pecks, rolling bales or bowled birds. It ends your turn.</li>
            <li><strong>Lay:</strong> Henrietta can lay one egg a battle. After a couple of rounds it hatches into a chick that fights for her squad: small, quick, and armed with eggs. Smash the other side’s egg before it hatches. It ends your turn.</li>
          </ul>

          <h3>Twine, spin and the crop duster</h3>
          <ul>
            <li><strong>Twine:</strong> an item. While your bird has some, a little hook on the field shows where it would catch along your aim (point at its button to see the line). Use it: the twine hooks in and your bird hangs from it. Walk to swing, aim up and down to climb or let it out, and Jump to let go and fly on. It comes away at the end of the turn.</li>
            <li><strong>Spin:</strong> before a throw, tap Spin. Backspin holds a shot up a little longer and stops a bouncing one dead; topspin dips it sooner and runs a bouncer on along the ground.</li>
            <li><strong>Crop duster:</strong> a rare crate holds one. Pick it from the shots and hold Throw: the red marks on the ground slide out as the power builds. Let go, and a plane flies over and drops six seed bombs along them. The wind still carries the bombs.</li>
          </ul>

          <h3>Fury</h3>
          <p>Every bird has a fury bar along its signature shot. It fills as the bird deals damage and, faster, as it takes it. Full, the bird glows, and its next signature shot goes as a super one: bigger, harder, and one more of it in a volley. Challenges and puzzles play without fury.</p>

          <h3>Close range</h3>
          <ul>
            <li><strong>Peck:</strong> when another bird is right in front of yours, the Peck button lights up and orange brackets mark who it would hit. Peck it for a little damage and a big shove. Near the edge, that shove can put it in the drink. A peck is your attack for the turn.</li>
            <li><strong>Kick:</strong> scrape a small hole in the ground just ahead (point at the button to see where). It costs some legs but not your turn, so you can dig in before you throw.</li>
          </ul>

          <h3>The shots</h3>
          <p>Every bird throws eggs, as many as it likes. Each also has a few of its own signature shot.</p>
          <ul className="shotlist">
            {ROSTER.map((c) => (
              <li key={c.id}>
                <ShotIcon kind={WEAPONS[c.signature].kind} size={28} />
                <span>
                  <strong>{WEAPONS[c.signature].name}</strong> ({c.name}). {WEAPONS[c.signature].blurb}
                </span>
              </li>
            ))}
          </ul>

          <h3>The field</h3>
          <ul>
            <li>Every blast takes a bite out of the ground. Dig the floor out from under someone and they fall.</li>
            <li>A long fall hurts, and getting hurt on your own turn ends it. A fall into the drink is the end of that bird (unless swimming is on).</li>
            <li>A bird blasted into another bowls it over: both take a knock, and the shove carries on into the second bird.</li>
            <li>A big hit (35 or more) leaves a bird dizzy: stars round its head, and on its next turn it cannot walk or jump.</li>
            <li>A bird that has been in the water is soaked for a couple of its turns: fire cannot burn it until it dries out.</li>
            <li>Fire spreads with the wind along grass and straw, one patch a turn. Bare dirt, mud, the water and rain stop it.</li>
            <li>Golden eggs bounce: set their fuse from one to five seconds before you throw.</li>
            <li>Crates float down every few turns. Walk into one to take it. A feed sack heals; an egg box gives two more signature shots; a wooden crate holds an item.</li>
            <li>Fire: Pepper’s chilli seeds leave the ground burning for a few turns, and it burns anyone standing in it at the end of each turn.</li>
            <li>Hens can flap once in mid-air: press Jump again. Roosters throw furthest. Chicks are small and walk furthest.</li>
            <li>If a battle drags on, the drink starts to rise.</li>
            <li>Rain puts out fires, stops anything new catching, and makes the ground slick, so birds slide further.</li>
            <li>In fog, a bird can only be seen by the other side when one of theirs is close by, or for about a round after a throw or a blast near it gives it away. The CPU plays by the same rule.</li>
            <li>Snow settles a little on top of the ground every turn: holes fill and the ground slowly rises.</li>
            <li>At night you only see what is lit: your own birds, whoever is up, lanterns, fires, and every blast for a moment after it goes off. Birds in the dark have no name tag and no arrow at the screen’s edge.</li>
          </ul>

          <h3>Items</h3>
          <p>Every bird starts with one, and wooden crates hold more. Using an item never ends your turn.</p>
          <ul>
            <li><strong>Wing boost:</strong> a huge leap the way your bird is facing, and a slow glide down that never hurts. It works during a retreat, too.</li>
            <li><strong>Nest:</strong> the next blast to reach your bird does no damage and only half the shove.</li>
            <li><strong>Plank:</strong> laid ahead of your bird’s feet, to bridge a gap or roof over a hole.</li>
            <li><strong>Shovel:</strong> digs a foxhole straight down where your bird stands, and it drops in. Good cover, and it does not end your turn.</li>
            <li><strong>Scarecrow:</strong> stands a scarecrow up just ahead of your bird. It stops shots and soaks up a blast or two before it falls apart, and the CPU cannot tell it from a bird. In fog it stays hidden like a bird would.</li>
          </ul>

          <h3>The fields</h3>
          <ul>
            <li>The barnyard, the cornfield and the haystacks have feed drums. A blast that reaches one sets it off.</li>
            <li>The henhouse floor is deep straw: walking through it uses up twice the legs.</li>
            <li>On the coop roofs the wind gusts, changing every couple of seconds while you aim.</li>
            <li>In winter, the ice is slippery. Birds slide on it, and slide a long way when thrown.</li>
            <li>Down the mole burrows the groundwater starts rising sooner.</li>
            <li>In the orchard, a blast near an apple tree shakes the apples down: they hurt whoever they land on, and an apple on the ground is food.</li>
            <li>The grain silo is steel: only a direct hit dents it, and shots glance off it (twice at most) before they go off. Lob over it, or bank a shot off it.</li>
            <li>The beehive meadow has hives standing about. A blast lets the bees out, and they chase down and sting whichever bird is nearest, friend or foe. Its honey-soaked patches take three times the legs to cross, and only let a bird hop. The CPU keeps off the honey, and does not stand nearest a hive if it can help it.</li>
            <li>The pond, the barnyard and the orchard have patches of mud: a shot that lands in mud goes off small, and walking through it uses twice the legs.</li>
            <li>The barnyard, the cornfield and the haystacks have round bales. A blast sets one rolling; it rolls downhill and flattens anyone in its way.</li>
            <li>On the pond, the tide comes in and goes out again every few turns.</li>
            <li>The cornfield, the haystacks and the yard in winter have a windmill. Its sails turn with the wind and push any shot that flies through them round the way they turn.</li>
            <li>The barnyard, the cornfield and the coop roofs have springboards. Anything that lands or walks on one is thrown high in the air: birds, and rolling bales too.</li>
          </ul>

          <h3>Farm events</h3>
          <p>With this rule on, every third turn the farm does something: a gust turns the wind right round, a fox runs in and bites the nearest bird (a blast nearby scares it off), lightning strikes somewhere, a couple of crates come down, a hawk snatches a bird and drops it somewhere else (dry ground if it can find any; a blast near it makes it let go), or a downpour turns a stretch of ground to mud.</p>
          <h3>Slowed down, and moved about</h3>
          <ul>
            <li><strong>Stuck in honey:</strong> a bird caught by Clover’s honey pot walks half as far on its next turn and cannot jump or flutter. Items still work.</li>
            <li><strong>Frozen:</strong> a bird caught by a cold snap cannot walk or jump at all on its next turn, though it can still throw. A cold snap also puts out fires near it.</li>
            <li><strong>Swaps:</strong> where Scramble’s Switcheroo lands, Scramble changes places with the nearest bird; with nobody near, Scramble goes there itself. A Mix-up swaps the two birds nearest to it, wherever Scramble is. A braced bird stays put.</li>
          </ul>

          <h3>More rules</h3>
          <ul>
            <li><strong>Swimming:</strong> a bird that lands in the drink treads water instead of going under. It loses a little health each turn and has its next turn to paddle to a bank low enough to climb; still in the water after that, it goes under. Puddles always swims, and never tires.</li>
            <li><strong>Tides:</strong> the water rises and falls every few turns on every field, not just the pond.</li>
            <li><strong>Nest eggs:</strong> each squad has a big egg at its end of the field. Smash a squad’s nest egg and that whole squad is out.</li>
            <li><strong>Corn to spend:</strong> nobody starts with an item; instead every point of damage your squad deals earns a cob of corn, and the corn button on your turn opens a shop: an item for 40 to 60, two more signature shots for 80.</li>
            <li><strong>Dig in first:</strong> the first two rounds are for building. Every throw is a mound of dirt that hurts nobody, nobody can peck, and each bird gets a plank and a shovel to start with. Then the fighting begins, and the water and the crates come that much later.</li>
          </ul>

          <h3>Mutators</h3>
          <p>Switches for silly battles, under More rules, in any mix: <strong>low gravity</strong> (shots and birds float), <strong>giant blasts</strong> (every hole much bigger), <strong>one-hit knockouts</strong> (any blast or peck that hurts a bird knocks it out) and <strong>endless signature shots</strong>.</p>

          <h3>More ways to play</h3>
          <ul>
            <li><strong>King of the hill:</strong> a flag marks the hilltop near the middle. At the end of each turn, if only one squad has birds standing in the ring, it scores a point. First to the target wins, or knock everyone else out as usual.</li>
            <li><strong>Challenges:</strong> short puzzles with one bird and a few throws. Some have straw bullies that walk at your bird on their turn and peck it; they are too heavy to shove far, but honey, frost and mines still work on them. Straw lobbers stay put and lob an egg at your bird instead, high and allowing for the wind; a roof over your bird catches it. Stuck? Each challenge has a Show me, on its card and after a failed try, that plays a way through. In the field editor you can make your own, with dummies that stand still, bullies that fight back, or lobbers that throw back; Check it looks for a way through for you, and shows it.</li>
            <li><strong>Egg golf:</strong> one bird and a hole at the far end, or nine holes in a row with a scorecard. Each field has its own hole, always the same, and the faint numbered eggs are your best round on it. Up to four people can pass the device round, and a CPU golfer can join in. Set a golf hole down on a field in the editor to play your own. The golf egg bounces and rolls and never goes off; your bird walks to wherever it stops. In the water costs a stroke. Fewest throws wins; par depends on how far the hole is.</li>
            <li><strong>Boss raid:</strong> your squad and a CPU squad together against the Gobbler, a turkey the size of a shed. It throws prize pumpkins, stomps the ground to fling everyone near it, whistles up foxes, and gets furious at half health. It is hard to shove.</li>
            <li><strong>The long road:</strong> eight battles on different fields. After every win your squad picks one of three perks; one loss ends the road. The other squads pick up perks too.</li>
            <li><strong>Your flock:</strong> your birds earn experience in battle and go up levels. At each level a bird picks one of two perks for good. Perks count in quick battles, free-for-all, team battles, king of the hill, boss raids and on the long road.</li>
            <li><strong>Beyond the yard:</strong> once Old Spur is beaten, a second campaign chapter: tides, nest eggs, a hilltop, rolling hay, the silo, Clover's beehive meadow, and the Gobbler at the end.</li>
            <li><strong>Picking up a battle:</strong> a battle left part way (the app closed, the phone rang) is kept, and the title screen offers to carry on from the start of the turn it was left in. That goes for quick battles, the campaign, survival, the long road and golf.</li>
            <li><strong>Watching again:</strong> when a bird goes down, time slows for a moment (not with calm motion on), and at the end the result offers the battle’s best moment.</li>
            <li><strong>Advanced lessons:</strong> under Learn on the title screen, short lessons for brace, spin, twine, fury, the crop duster and more.</li>
            <li><strong>CPU personalities:</strong> each CPU squad plays its own way, shown by its name: reckless squads throw their best and don’t mind getting hurt, careful ones hate hurting themselves and dig in, and tricksters go for shoving birds off things.</li>
            <li><strong>Where the CPU stands:</strong> it walks out of fires and off honey, steps back from the edge of the water, and stops short of any mine it would walk onto. It lays mines of its own in your way: a shell mine that lands where you will walk, between you and it, is worth something to it even with nobody beside it yet.</li>
          </ul>

          <h3>Team battles</h3>
          <p>Four squads on two sides: Straw and Clover against Slate and Rose. Partners start next to each other and win together, but shots still hurt your partner, so mind where they land.</p>
        </div>
      </div>
    </div>
  );
}
