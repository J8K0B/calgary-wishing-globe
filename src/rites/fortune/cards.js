// What the old announcer has on his cards. Eight ranks, from the best day there is to the freeway at five o'clock, and forty rides to call.
//   RANKS     from the best to the worst: { name, means (for those who do not know the city), word (to the visitor), tone, kick } kick: a gopher will eat it
//   RIDES     { rank, verse }: how often a rank comes up is simply how many rides it has
//   ADVICE    three of the five go on every card, by the tone of the day
//   NUMBERS   lucky, all of them, and true
// Nobody is told anything here that a kind neighbour would not say over the fence.
export const RANKS = {
  yahoo: { name: 'YAHOO!', means: 'As good as it gets.', word: 'Hats off, {0}. They do not come better than this one.', tone: 'good' },
  powder: { name: 'Fresh powder', means: 'Very good. Nobody has stepped in it yet.', word: 'All of it is yours, {0}. Go first.', tone: 'good' },
  macleod: {
    name: 'Green lights on Macleod',
    means: 'Good. Macleod Trail has a great many lights, and most of them are red.',
    word: 'It all lines up today, {0}. Do not ask how.',
    tone: 'good',
  },
  chinook: { name: 'Chinook by noon', means: 'It gets better. A warm wind is on its way.', word: 'Give it until lunch, {0}.', tone: 'fair' },
  cloudy: {
    name: 'Partly cloudy',
    means: 'Fair. It could go either way, and it probably will.',
    word: 'A perfectly good day, {0}. Nobody writes songs about those.',
    tone: 'fair',
  },
  roadwork: {
    name: 'Road work',
    means: 'Slow. There are two seasons here, winter and this one.',
    word: 'You will get there, {0}. You will also see a lot of cones.',
    tone: 'bad',
    kick: true,
  },
  heater: {
    name: 'Frozen block heater',
    means: 'Poor. The thing that keeps a car from freezing has frozen.',
    word: 'It has nothing to do with you, {0}. It is the cold.',
    tone: 'bad',
    kick: true,
  },
  deerfoot: {
    name: 'Deerfoot at five',
    means: 'The worst there is. Deerfoot Trail is the freeway, and at five everybody is on it.',
    word: 'Well, {0}. Somebody had to get it.',
    tone: 'bad',
    kick: true,
  },
};

const ride = (rank, ...verse) => ({ rank, verse });
export const RIDES = [
  ride('yahoo', 'The gate flies open, hold your hat,', 'the stands are on their feet.', 'Today you could ride anything,', 'including Centre Street.'),
  ride('yahoo', 'Today the syrup finds your plate,', 'the parking lot finds you,', 'and somebody you like a lot', 'is thinking of you too.'),
  ride('yahoo', 'The horn goes off, the light turns red,', 'they’re singing in the stands.', 'You only came to tie your skate.', 'Now wave to all your fans.'),
  ride('yahoo', 'The magpie gave your earring back.', 'The bus was early too.', 'They’d write a song about today', 'if they could rhyme with you.'),

  ride('powder', 'It snowed all night on everything,', 'and not a track is showing.', 'Whatever mess was here before', 'is white now. Keep on going.'),
  ride('powder', 'The hill is new from top to toe,', 'the lift is standing by.', 'Go first, go slow, and if you fall', 'then fall toward the sky.'),
  ride('powder', 'Last night the sky shook out its quilt', 'and covered up the town.', 'Go out and sign it with your boots', 'before they plough it down.'),
  ride('powder', 'A sleeping street, a perfect white,', 'a shovel by the door.', 'Do next door’s walk along with yours.', 'That’s what the snow is for.'),
  ride('powder', 'The dog goes in up to the ears,', 'the hare has lost the trail.', 'Today is one enormous joke.', 'Be sure to wag your tail.'),

  ride('macleod', 'From Anderson to Stampede Park', 'and never touch the brake.', 'Don’t tell a soul how it was done.', 'They’d say that it was fake.'),
  ride('macleod', 'One green, two green, another green,', 'the truck ahead is turning.', 'You’ll be so early getting there', 'the lamps will still be burning.'),
  ride('macleod', 'The train is at the platform now,', 'the doors are open wide.', 'There’s one free seat, and it is warm.', 'The wind is on your side.'),
  ride('macleod', 'The form goes through, the line is short,', 'the clerk has time to chat.', 'You’d like to know what day this is?', 'Let’s have more days like that.'),
  ride('macleod', 'The wind is at your back today', 'from Airdrie to the Bow.', 'It doesn’t ask you where you’re off.', 'It only tells you: go.'),
  ride('macleod', 'The lions on the bridge all nod', 'as you are driving through.', 'They’re made of concrete. They don’t nod.', 'They made it up for you.'),

  ride('chinook', 'It starts out cold, it starts out grey,', 'you’re wearing every sweater.', 'By lunch there is an arch out west', 'and everything is better.'),
  ride('chinook', 'Don’t judge the day by eight o’clock,', 'your boots, your hair, your mood.', 'There’s something warm behind the hills', 'and it is bringing food.'),
  ride('chinook', 'Somebody who was cold to you', 'is thawing since last night.', 'Around here it takes half a day', 'to set the weather right.'),
  ride('chinook', 'Keep hold of scarf and hat and plans,', 'the wind is coming round.', 'It takes what wasn’t fastened well', 'and leaves you on warm ground.'),
  ride('chinook', 'The icicle above your door', 'is ready to let go.', 'Stand somewhere else, and then enjoy', 'the end of all that snow.'),
  ride('chinook', 'The puddles come, the toques come off,', 'the neighbours all come out,', 'and someone barbecues in shorts.', 'That’s what it’s all about.'),

  ride('cloudy', 'Some sun, some cloud, a bit of wind,', 'a mitten on a fence.', 'Not every day is poetry,', 'but most of them make sense.'),
  ride('cloudy', 'You’ll lose a glove, you’ll find a dime,', 'the soup is nearly hot.', 'It doesn’t sound like much, but still,', 'it comes to quite a lot.'),
  ride('cloudy', 'The forecast says it could be both,', 'and so could anyone.', 'Bring one umbrella, one good hat,', 'and half a cinnamon bun.'),
  ride('cloudy', 'The river’s neither high nor low,', 'your change is one thin dime.', 'An ordinary day in town', 'is not so hard to rhyme.'),
  ride('cloudy', 'The hare is white, the fence is brown,', 'the sky is in between.', 'The best thing that will come today', 'comes close to you, unseen.'),
  ride('cloudy', 'Ask any two which way to go', 'and get three answers back.', 'Then follow somebody with skates.', 'They know the shortest track.'),
  ride('cloudy', 'It’s not the day for anything', 'that needs a second try.', 'Sit down and have a look at things.', 'They like it. So do I.'),

  ride('roadwork', 'The cones are out, the lane is closed,', 'the digging has begun.', 'The sign says thank you, nearly there,', 'since nineteen ninety-one.'),
  ride('roadwork', 'You’ll take a detour, then a turn,', 'and then another one,', 'and find a bakery down there', 'before the day is done.'),
  ride('roadwork', 'Somebody holds a sign that’s red', 'and slowly turns it round.', 'There’s nothing you can do but wave.', 'They wave. You’ve gained some ground.'),
  ride('roadwork', 'Whatever you had planned for two', 'will happen around four.', 'So take along today the book', 'you meant to read before.'),
  ride('roadwork', 'They’ve dug a hole, they’ve filled it in,', 'they’ve dug it out again.', 'They’re looking for a coffee cup.', 'They had it until ten.'),

  ride('heater', 'You plugged it in, or so you thought.', 'The cord says you did not.', 'So walk today. It’s blue, it’s free,', 'and soon you will be hot.'),
  ride('heater', 'It turns, it coughs, it turns no more.', 'You know just how it feels.', 'But next door has a set of cables', 'and also has four wheels.'),
  ride('heater', 'The morning says it’s not at home,', 'the coffee has a skin.', 'Go back to bed for seven minutes', 'and then once more begin.'),
  ride('heater', 'It’s thirty under, and the wind', 'is making rude remarks.', 'Put on the socks that someone knit', 'and let it talk. It barks.'),

  ride('deerfoot', 'Red lights ahead, red lights behind,', 'and nobody is moving.', 'Sing something loud. You’ve got the time,', 'and you have been improving.'),
  ride('deerfoot', 'The radio says: avoid the road', 'that you are on right now.', 'You will get home. You always have,', 'and no one quite knows how.'),
  ride('deerfoot', 'The geese are passing you on foot.', 'The sunset’s passing too.', 'Let someone in. It costs a length,', 'and somebody likes you.'),
];

export const ADVICE = [
  {
    id: 'work',
    name: 'Work',
    good: [
      'Ask for it today. They were going to offer.',
      'Somebody will read your whole email.',
      'The meeting is cancelled, and there is cake anyway.',
      'Say your idea out loud. The room has been waiting for one.',
      'What took a week will take an hour. Tell nobody.',
    ],
    fair: [
      'Start with the small one. The big one will feel left out and behave.',
      'It could have been an email. Be glad of the company.',
      'Save your work. Save it again.',
      'Somebody down the hall knows how the printer works. Be nice to them.',
      'Do the thing you have been walking around. It is smaller up close.',
    ],
    bad: [
      'Let it ring once. Then be kind.',
      'The computer would like to update. Let it have its moment.',
      'Read it twice before you send it. Have lunch. Read it again.',
      'Nobody is looking at the clock except you and everybody.',
    ],
  },
  {
    id: 'love',
    name: 'Love',
    good: [
      'They noticed. They have been practising what to say.',
      'Share your blanket. It is going very well.',
      'Write the note. It will be kept in a drawer for years.',
      'Somebody would like to hold the other end of your scarf.',
      'Say it first. You are right.',
    ],
    fair: [
      'Bring two coffees and see who turns up.',
      'Ask how their day was, and wait for the second answer.',
      'Dance in the kitchen. Skill is not required.',
      'Whoever scrapes your windshield means something by it.',
      'Listen more than you talk, even to the dog.',
    ],
    bad: [
      'No texting from the parking lot. Go home, eat, sleep, then see.',
      'That was the cold talking, on both sides.',
      'Say sorry for the small thing. The big one will follow.',
      'Cats count.',
    ],
  },
  {
    id: 'weather',
    name: 'Weather',
    good: [
      'Blue, all the way to the mountains.',
      'Cold enough to sparkle, and no wind at all.',
      'The sun has been asking about you.',
      'Off with one layer at noon. You will not miss it.',
      'Snow overnight, sun in the morning. Somebody planned that.',
    ],
    fair: [
      'Dress for four seasons. Around here that is called a day.',
      'If you do not like it, wait ten minutes.',
      'The sky cannot decide. You do not have to either.',
      'One good toque beats three opinions.',
      'It feels like minus something. It always feels like something.',
    ],
    bad: [
      'Sideways, mostly.',
      'Zip it up to the top. Yes, that one too.',
      'The wind would like to tell you its whole life story.',
      'Stay in, and call it character.',
    ],
  },
  {
    id: 'mitts',
    name: 'Lost mitts',
    good: [
      'Look in the sleeve.',
      'Both of them, in the pocket where you looked first.',
      'Somebody has put it on a fence post. It is waving at you.',
      'The left one is on its way home by itself.',
      'You will find one that is not yours, and it fits.',
    ],
    fair: [
      'One will turn up. It is the one you still had.',
      'Ask the dog.',
      'Under the car seat, beside a very cold french fry.',
      'Wear two that do not match. People will think it is a style.',
      'In April, under the snow, where you said it was.',
    ],
    bad: [
      'It was a good mitt. Say a few words.',
      'The magpie has no idea what you are talking about.',
      'The other one has plans as well. Tie them together.',
      'Pockets are a kind of mitt.',
    ],
  },
  {
    id: 'parking',
    name: 'Parking',
    good: [
      'Right in front. Take a picture, nobody will believe you.',
      'Somebody pulls out as you pull in. Wave.',
      'The sign says you may. Read it again. It really does.',
      'First try, between two trucks, and people saw it.',
      'Level one, beside the door. Buy yourself something nice.',
    ],
    fair: [
      'Write down which level. You think you will remember.',
      'Ten minutes away, through a nice part of town.',
      'Take the train. The wind is paying.',
      'Between two trucks. Breathe in.',
      'Everybody is circling. Circle the other way.',
    ],
    bad: [
      'You are on level four. You will look on level three.',
      'That is no parking spot. That is a fire hydrant under snow.',
      'Walk. It is good for you, and it makes a better story.',
      'There are lines under all that snow. It is a matter of faith.',
    ],
  },
];

export const NUMBERS = [
  [2, 'That is how many Brians skated for the gold in 1988.'],
  [3, 'Sisters, all of them mountains.'],
  [4, 'Men from Jamaica, and one sled.'],
  [5, 'O’clock. Keep off Deerfoot.'],
  [8, 'Seconds. Hold on.'],
  [9, 'The number under the most famous moustache in hockey.'],
  [12, 'The Stampede began in 1912.'],
  [13, 'Above, in January of 1983. Nobody here is afraid of a 13.'],
  [17, 'Below, only four hours earlier.'],
  [19, 'Dollars, and 88 cents. That bought you a brick in 1988.'],
  [23, 'The first pancakes on the street were flipped in 1923.'],
  [24, 'Percent for the magpie, who would like that counted again.'],
  [26, 'Tipis stand at the Elbow River Camp in July.'],
  [32, 'Columns hold up the ring of the Dome.'],
  [40, 'Below is the same in Celsius and in Fahrenheit. Everybody agrees on it.'],
  [44, 'Percent for the chickadee, who thanks you all.'],
  [46, 'The white hat was born in 1946.'],
  [68, 'The Tower opened in 1968.'],
  [70, 'Metres. Eddie jumped off that one, too.'],
  [75, 'Million years ago there was a beach near here.'],
  [83, 'The Dome opened in 1983.'],
  [88, 'You know why.'],
  [89, 'It was a very good spring.'],
  [99, 'Somebody up north had it first. It is still a nice number.'],
  [100, 'Shakes. Try it, and watch the buckle.'],
  [191, 'Metres of Tower.'],
  [403, 'That is the area code. Somebody should call.'],
];
