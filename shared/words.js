// Hat checks: three plain words on a cloakroom ticket, such as "maple-otter-lantern". They bring a globe back on another device.
// About 1,100 short, friendly words. No two sound alike or differ by a single letter, so one slip of the pen can be put right.
import { fold } from './names.js';

export const WORDS = `
  abacus acacia acorn acrobat admiral adobe agate airplane airport airship album alcove alfalfa algebra alley almanac almond alpaca alpine amigo amulet anchor anemone angel
  anthem antique antler anvil apple apricot apron arbor arcade archway arctic aroma arrow artist arugula aspen astral atlas atom attic auburn aviary avocado awning azalea
  azure baboon backpack badge bagel bagpipe bakery balcony ballad ballet balloon balsam bamboo banana banjo banner banquet barista barley barn barrel basin basket bassoon
  baton bayleaf beacon beagle beaker beanbag bedrock beehive beetle bellhop beluga bench beret bicycle bingo biplane birch birdsong biscuit bison blanket blazer blender
  blimp blossom blouse bluebell bluff bobbin bobcat bonfire bonnet boots borough botany bottle bounty bouquet bowl boxcar braid bramble branch bravo breeze brick bridge
  bristle bronze brook brownie brush bubble bucket buckle budgie buffalo buffet bugle bulb bulldog bunny burger burrito burrow bustle butler button buzzard
  cabbage cabin cable cactus cadet cafe calico calypso camel camera campfire canal canary candle candy canoe canola canopy canteen canyon caramel caravan cardigan cargo
  caribou carpet cartoon cascade cashew castle catalog catfish catnip caviar cedar celery cello chalet chapel chariot charm chatter cheddar cheese chef cherry cherub chess
  chestnut chicken chicory chime chimney chinook chipmunk chisel chorus chowder chuckle chutney cider cinema cinnamon circle circus citrus clam clarinet classic clever
  cliff clipper cloud cluster coast coaster cobalt cobweb cocoa coconut cocoon coffee collar colony comet comfort comic compass conifer cookie copper coral cornet cosmos
  costume cottage cotton couch courage cowbell coyote cozy crab crackle cradle crane crayon cricket crimson crisp crocus crouton crown cruiser crumpet cuckoo cumin cupcake
  curtain cushion custard cypress dabble dainty dance daydream delta denim dewdrop diamond diary dimple dimsum diner dogwood dolphin domino donkey doodle doorbell dove
  dragon dreamer drizzle drum duet dune dusk dynamo early earmuff earth easel echo eclair eclipse elder elegant elephant elixir ember emblem emerald encore epic equator
  evening everest fairway falafel falcon fancy fanfare farmer feather fedora fennel fern ferret fiddle fiesta finale finch firefly fireside fjord flag flamingo flask fleece
  flicker flint float florist flurry flute foghorn foliage fondue football foothill footpath forest forge fork fortune fossil freesia fresco fresh fringe frisbee frog
  frolic frost fruit fudge fuzzy gadget galaxy gallery gallop gander garage garden garland garlic garnet gateway gazebo gazelle gecko gelato gentle geyser giant gibbon gift
  giraffe glacier glade glass gleam glider glimmer glimpse glitter globe glow glyph gnome goat goblet goggles goldfish gondola goose gopher gosling gourd grain granite
  granola grape gravel gravy green grid griddle griffin grizzly grotto grouse grove guava guide guitar gulf gumdrop guppy gusto gymnast
  habitat halo hamlet hammock hamper hamster happy harmonica harp harvest hatbox haven hawk hayloft hayride hazelnut hedge hedgehog helix helmet herb heron herring hiccup
  hickory highway hiker hill hippo hobby hockey holiday hollow honey honeybee hoop horizon hotel huddle humble hummus husky
  iceberg icebox icecap icicle igloo iguana impala indigo ingot inkwell invent island ivory
  jacket jackpot jaguar javelin jazz jelly jester jetty jigsaw jogger journal journey jovial joyful jubilee juice jukebox jumbo jumper jungle juniper jupiter
  kaftan kale kangaroo kayak kazoo kebab keepsake kelp kestrel ketchup kettle keyhole kind kindle kindness kingdom kiosk kitchen kite kitten kiwi koala
  ladder ladle ladybird ladybug lagoon lake lakeside lamb lantern lapel larch lark larkspur lasagna lasso lattice laughter laurel lavish leaf legend lemon lemur lentil
  lettuce library lilac limber lime linen lion lizard llama lobster lodge loft lollipop longbow lotus lucky luggage lullaby lunar lunch lupine lyric
  macaroni macaw mackerel magenta magic magnet magpie mailbox mallard mammoth manatee mandarin mango mantis maple marble margin marigold marimba marina marker marmot maroon
  marvel mascot matcha mayfly maypole meadow melon memento meow mermaid mesa meteor metro midway mighty milk mimosa mineral minnow mint minuet miracle mirror mocha monarch
  monocle monsoon moon moonbeam moonlit mosaic moss moth motto mouse muesli muffin mural museum mushroom muslin mustang myrtle mystery
  nacho napkin narwhal nature navy nebula necklace nectar needle neon neptune nest nickel nimble noble nomad north notebook nougat novel nutmeg nutshell
  oasis oatcake oatmeal oblong oboe ocean ocelot octave octopus odyssey onion onyx opera orange orbit orchard orchid oregano organ oriole osprey ostrich otter ottoman oven
  overcoat oxygen oyster pacific paddle padlock paint palace palm pancake panda panther papaya paper paprika parade parakeet parasol parcel parka parrot parsley parsnip
  pasta pastel pastry pathway patio pavilion peach peacock peanut peapod pebble pecan pelican penguin pennant peony pepper perfume pesto petunia pheasant piano pickle
  picnic pigeon piglet pilgrim pillar pillow pilot pine pinecone pinto pioneer pirate pitcher pixel pizza plaid planet platypus playful plaza plover pocket poem polar polka
  pollen polygon pomelo poncho pond ponytail popcorn popsicle porch porridge portal postcard poster potato pottery powder prairie prelude present pretzel primrose prism
  pudding pulley pumpkin puppet purple puzzle pyramid quail quartet queen quest quick quiet quill quince quinoa quintet quiver quiz quokka
  rabbit raccoon radar radiant radio radish raft rafter railway rainbow raindrop rainfall raisin rally rattle ravioli recipe record redwood reggae reindeer rejoice relay
  remedy rhino rhubarb ripple risotto river robot rodeo roller romance roost rooster rosette rowboat rudder rugby runway rustic
  saffron sailboat salad salmon sampler sandal sandbox sandwich sapling sapphire satchel satin saturn saucer sauna savanna savory sawdust scallop scamper scarf scarlet
  scatter scenic school scout scroll seabird seagull seahorse seashell season seesaw sequel serene sesame shadow shawl sheep shelter sherbet shield shimmer shingle shore
  shovel shrub shuffle shuttle sidecar signal silver sincere skate sketch skipper skylark sled sleepy slipway sloth slumber smile snippet snorkel snow snowball snowdrop
  snowman snowshoe snug soap soccer sofa solo sonata songbird sorbet south spaniel spark sparkle sparrow spatula spice spinach spiral spirit splash sponge spool sprig
  sprinkle sprout spruce spyglass square squid squirrel stable stamp star stardust starfish starling station steam stone stork street strudel studio sturdy sugar summit
  sunbeam sundial sunfish sunlight sunrise sunset sunshine superb supper swallow swan sweater swift swing sycamore syrup
  tabby tablet taco tadpole taffy talent tandem tangram tapioca tassel tavern taxi teacake teacup teak teapot teaspoon teddy tennis tent theater thicket thimble thistle
  thread thrive thrush thumb thunder tiara tidy tiger tile tiptoe titan tomato tomcat tonic topaz toque tortoise totem toucan towel tractor trail tram tree treetop trellis
  tribute trilogy trinket triumph trombone trophy trout truffle trunk tuba tugboat tulip tundra tunnel turnip turtle tutor twig twine twinkle twirl
  ukulele ultra umbrella unicorn upbeat urchin valiant valve vanilla velour velvet vibrant viking village vinegar viola violin volcano voyage
  waffle wagon walkway wallaby walnut walrus waltz warbler waxwing weekend welcome wheat wheel whimsy whisker wicker wiggle wildcat wildwood windmill window wink winsome
  winter wisdom wish wobble wolf wombat wonder wondrous woodland wool woolly wreath
  yacht yearbook yellow yeti yodel yogurt yoyo zebra zenith zephyr zigzag zipper zodiac
`
  .trim()
  .split(/\s+/);

const KNOWN = new Set(WORDS);
const COUNT = 3;

/** A new code. `random(n)` gives a whole number from 0 to n - 1, from a source nobody can guess. */
export function hatCheck(random) {
  const code = new Set();
  while (code.size < COUNT) code.add(WORDS[random(WORDS.length)]);
  return [...code].join('-');
}

/** Could one letter too many, too few, wrong or swapped turn a into b? */
function oneSlip(a, b) {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const x = a.slice(i),
    y = b.slice(i);
  return x.slice(1) === y.slice(1) || x.slice(1) === y || x === y.slice(1) || (x[0] === y[1] && x[1] === y[0] && x.slice(2) === y.slice(2));
}
function repair(word) {
  if (KNOWN.has(word)) return word;
  const close = word.length > 3 ? WORDS.filter((w) => oneSlip(word, w)) : [];
  return close.length === 1 ? close[0] : '';
}

/** What someone typed, as the code it means: "Maple, oter LANTERN" -> "maple-otter-lantern". '' if it cannot be one. */
export function readHatCheck(input) {
  const typed = fold(String(input ?? '').slice(0, 200))
    .split(/[^a-z]+/)
    .filter(Boolean);
  if (typed.length === 1) {
    // written without a gap
    const s = typed[0];
    for (let i = 4; i <= 8; i++)
      for (let j = i + 4; j <= i + 8; j++)
        if (KNOWN.has(s.slice(0, i)) && KNOWN.has(s.slice(i, j)) && KNOWN.has(s.slice(j)))
          return [s.slice(0, i), s.slice(i, j), s.slice(j)].join('-');
    return '';
  }
  const words = typed.map(repair);
  if (typed.length > COUNT) words.splice(0, words.length, ...words.filter(Boolean).slice(-COUNT)); // "my hat check is maple otter lantern"
  return words.length === COUNT && words.every(Boolean) ? words.join('-') : '';
}
