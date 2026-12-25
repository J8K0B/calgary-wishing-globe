// Which words on a ballot need care.
//
//   screenWords(text) -> ''         ordinary words
//                        'care'     their writer, or someone close to them, may be in crisis
//                        'threat'   they wish harm on someone
//   careReply(flag, { firstName, helplineUrl }?) -> { text, link: { text, href } }   what the globe answers, or null
//
// Patterns cannot judge people. So: if in doubt about a crisis, a kind word too many costs nothing. If in doubt about a
// threat, the words stand. The vote counts in any case. Phrases that only sound dark ("dying to see
// Paris", "kill it at my exam") are taken out first. Everything is matched on folded text: no capitals, no accents.
import { HELPLINE_URL } from './config.js';
import { fold } from './names.js';
import { isGivenName } from './people.js';

const any = (...parts) => new RegExp(parts.flat().join('|'), 'u');
const every = (...parts) => new RegExp(parts.flat().join('|'), 'gu');

// ---- English

/** Spelled out, so that one pattern covers "don't", "dont" and "do not". Sentences end in " . ". */
function english(t) {
  return ` ${t
    .replace(/\bcan(?:'?t|not)\b/g, 'can not')
    .replace(/\bwon'?t\b/g, 'will not')
    .replace(/\bain'?t\b/g, 'is not')
    .replace(/\b(do|does|did|is|are|was|were|has|have|had|would|could|should|must|need)n'?t\b/g, '$1 not')
    .replace(/\bi'?m\b/g, 'i am')
    .replace(/\bi'?ve\b/g, 'i have')
    .replace(/\bi'd\b/g, 'i would')
    .replace(/\bid (?=rather|like|love|be|die|kill)/g, 'i would ')
    .replace(
      /\bill (?=(?:just |never |always |finally )?(?:kill|murder|stab|end|be|die|make|shoot|hurt|beat|burn|go|find|get|do)\b)/g,
      'i will ',
    )
    .replace(/\blet'?s\b/g, 'let us')
    .replace(/\b(he|she|it|that|what|there|who|here|life|everyone)'s\b/g, '$1 is')
    .replace(/\b(he|she)s\b/g, '$1 is')
    .replace(/'ll\b/g, ' will')
    .replace(/'re\b/g, ' are')
    .replace(/\b(they|you)re\b/g, '$1 are')
    .replace(/'ve\b/g, ' have')
    .replace(/'d\b/g, ' would')
    .replace(/(^| )'?em\b/g, '$1them')
    .replace(/\bim+a\b/g, 'i will')
    .replace(/\bwantto\b/g, 'want to')
    .replace(/\b(want|wanted|going|need|like|ready|pray|hope) (?:2|too) (?=[a-z])/g, '$1 to ')
    .replace(/\bkys (?=myself)/g, 'kill ')
    .replace(/\bgonna\b/g, 'going to')
    .replace(/\bwanna\b/g, 'want to')
    .replace(/\b(?:gotta|hafta)\b/g, 'have to')
    .replace(/\btryna\b/g, 'trying to')
    .replace(/\bcommited\b/g, 'commit')
    .replace(/\banymore\b/g, 'any more')
    .replace(/\b(my|him|her|them|your) (sel(?:f|ves))\b/g, '$1$2')
    .replace(/'/g, ' ')
    .replace(/ {2,}/g, ' ')} `;
}

const PARTNER =
  '(?:he|she|they|husband|wife|boyfriend|girlfriend|partner|ex|dad|father|stepdad|stepfather|mom|mum|mother|stepmom|stepmother|brother|uncle|grandfather|parents|someone|bf|gf)';
const SELF = '(?:myself|himself|herself|themself|themselves)';
const DARK =
  '(?:die|be dead|disappear|vanish|not exist|stop existing|cease to exist|(?:not|never)(?: ever)? wake(?: up|(?= (?:\\.|again)| $|$))|stop living|stop breathing|sleep forever|end it all|end it|not be alive|not be here|not live|bleed out|bleed to death)';
const SMALL =
  '(?:to |i |could |would |can |do |will |that |just |only |really |finally |simply |all |go |and |sleep |fall asleep |go to sleep |maybe |sometimes |now |today |tonight |soon |already |every day |either |honestly |please |myself )*';

// Said with a smile, or about something else.
const FIGURES = every(
  '\\b(?:dying|dies?|died|dead) (?:to|for|from|of|with) (?:some |a |an |the |pure |sheer )?(?:laughter|laughing|curiosity|boredom|hunger|thirst|heat|cold|embarrassment|envy|jealousy|shame|excitement|cringe|cuteness|happiness|joy|fomo)\\b',
  '\\bdying (?:to|for)\\b',
  '\\bto die for\\b',
  '\\b(?:would|will|could) (?:totally |literally |gladly |honestly |absolutely )?(?:die|kill) (?:for|to) (?=(?:a|an|some|the|that|this|to|see|have|get|be|meet|go|good|more|chocolate|pizza|coffee|tickets?)\\b)',
  '\\bdie (?:for|laughing|trying|hard|another day|smiling|happy|old|rich|a (?:legend|hero|happy|rich|free)\\b)',
  '\\bdie (?:my|his|her) (?:hair|roots|beard|jeans|eggs|shirt|t ?shirt)\\b',
  '\\bnever say die\\b',
  '\\bdo or die\\b',
  '\\b(?:before|until|till|when|if|after|once) (?:the day )?(?:i|we|you|he|she|they) (?:die|dies|am dead|are dead)\\b',
  '\\brather die than (?!live|keep|go on|wake|be here|feel|exist)',
  '\\b(?:bored|scared|tickled?|love[ds]? (?:you|him|her|it|them)|worked?|working|worried|worry|laugh(?:ed|ing)?|freez(?:e|ing)|frozen) (?:myself |me )?to death\\b',
  '\\bsick to death of\\b',
  `\\b(?:cut|cutting) ${SELF} (?:some|a|off|free|loose|shaving|while|on|in half|with paper)\\b`,
  `\\b(?:hurt|hurting|injure|injuring|cut|burn|burning|burned) ${SELF} (?:at|while|during|playing|running|skiing|snowboarding|skating|training|climbing|surfing|cooking|cycling|biking|on|out|when|in the (?:gym|kitchen))\\b`,
  `\\bkill(?:ing)? ${SELF} (?:laughing|at|with (?:work|training|exercise)|working|studying|over|for|trying|to (?:get|finish|be|make|please|meet))\\b`,
  `\\bshoot(?:ing)? ${SELF} in the foot\\b`,
  `\\bdrown(?:ing)? ${SELF} in (?:work|chocolate|coffee|love|ice ?cream|books|tea|cheese|cake)\\b`,
  `\\bwithout (?:killing|starving|hurting|harming|injuring) ${SELF}\\b`,
  `\\b(?:hang|throw|cut) ${SELF} (?:into|out there|to work)\\b`,
  '\\b(?:run|runs|running|swim|hike|climb|cycle|jog|walk|marathon|k|km|kilomet\\w+|miles?|stairs|gym|work ?outs?|squats?|spin class|burpees|mondays?|meetings?|small talk)\\b[^.]{0,30}\\bwithout (?:wanting to die|feeling like (?:dying|death|i (?:am dying|want to die))|dying|collapsing)\\b',
  '\\b(?:paint ?ball|laser ?tag|water (?:pistol |gun |balloon )?fights?|snow ?ball fights?|nerf|air ?soft|pillow fights?|among us|mafia|werewolf|cops and robbers|dodge ?ball|call of duty|counter ?strike)\\b[^.]{0,40}\\b(?:shoot|kill|hit|murder|destroy|beat|slaughter) [a-z]+',
  '\\b(?:shoot|kill|hit|murder|destroy|beat|slaughter) (?:[a-z]+ ){1,3}(?:at|in|with|during|playing) (?:a |the |our )?(?:paint ?balls?|laser ?tag|water (?:pistol|gun|balloon)s?|snow ?balls?|nerf|air ?soft|pillow|among us|mafia|dodge ?ball)\\b',
  '\\bsuicide (?:squad|doors?|bomb\\w*|prevention|awareness|attacks?)\\b',
  '\\b(?:career|social|political|financial) suicide\\b',
  '\\boverdos\\w+ (?:on|of) (?:\\w+ )?(?:chocolate|cuteness|love|caffeine|sugar|coffee|k ?pop|cake|cheese|anime|cats?|dogs?|puppies|kittens|books|happiness|joy|sushi|ramen|tea|sunshine|pancakes?|waffles?|syrup|bacon|poutine|beef|barbecue|bbq|donuts?|doughnuts?|popcorn|candy|ice cream|nachos|pizza|music|disco|hockey|art|culture|fun|glitter|nostalgia|snow)\\b',
  '\\b(?:beats?|beating) me (?:at|in|to|by|again at)\\b',
  '\\bhits? me (?:up|with|like|on|that|right|baby)\\b',
  '\\bhurts me (?:to|that|when|at)\\b',
  '\\bjump(?:ing)? off (?:a |the |that )?(?:\\w+ )?(?:bridge|cliff|rock|pier|jetty|boat|tower|building)s? (?:with|on|into|for) (?:a |the )?(?:bungee|parachute|rope|cord|paraglider|sea|lake|water|ocean|river|fun|charity|friends)\\b',
  '\\b(?:bungee|base) jump\\w*(?: off [\\w ]{0,30})?',
  '\\b(?:disappear|vanish) (?:into|to|for a (?:week|weekend|month|year|day|few)|on|with|from (?:instagram|facebook|social|the internet))\\b',
  '\\bend it (?:with|well|on|by|in|here|at)\\b',
  '\\btake my (?:own )?life (?:back|to|in|into|seriously|forward|less|more|as)\\b',
  '\\bend my life (?:as an?|of)\\b',
  '\\b(?:stop|tired of|sick of|hate|done with) living (?:in|with|at|from|on|like a|pay\\w*|off|out|under|alone|far|so far|here|there|apart|next)\\b',
  '\\b(?:not|never) (?:want to |wanna |like to |feel like |have to )?(?:live|living) (?:in|with|at|near|on|under|by|alone|here|there|next|so|from|far|apart|off|on|out|pay\\w*|like a)\\b',
  '\\bcan not live without\\b',
  '\\b(?:not|never) (?:want to |wanna |like to |feel like |have to )?wak(?:e|ing) up (?:at|early|so|before|late|to|with|in|tired|hungover|on|next|alone|angry|hungry|when|every|and)\\b',
  '\\btired of waking up (?:at|early|so|before|to|with|in|tired|alone|every)\\b',
  '\\bcan not go on (?:holiday|vacation|a|the|my|tour|trips?|dates?|with|without my|strike)\\b',
  '\\bcan not (?:take|stand|bear) (?:it|the) (?:with|to|for|off|out|when|if|that)\\b',
  '\\b(?:useless|hopeless|worthless|a failure|failure|empty inside) (?:at|with|in|when it comes)\\b',
  '\\bkill bill\\b',
  '\\bkilling (?:me|us) (?:softly|with)\\b',
  '\\b(?:kill|attack|slay|smother|shower) (?:him|her|them|you|people|everyone|everybody|qqname|my \\w+) with (?:kindness|love|laughter|hugs|kisses|my (?:smile|jokes|looks|outfit))\\b',
  '\\bknock (?:him|her|them|you|everyone) dead\\b',
  '\\bbreak a leg\\b',
  '\\bshoot(?:ing)? (?:him|her|them|you|people|everyone|my \\w+|the \\w+) (?:a|an|another) (?:message|text|email|mail|line|smile|look|dm|film|portrait|picture|photo)\\b',
  '\\bshoot(?:ing)? (?:(?:my|the|a|his|her|their) )?(?:\\w+ )?(?:s )?(?:wedding|portraits?|photos?|film|movie|video|hoops|stars|guns|baskets?|pool)\\b',
  '\\b(?:hips?|knees?|backs?|heads?|legs?|foot|feet|necks?|shoulders?|tooth|teeth|hands?|arms?|wrists?|ankles?|elbows?|joints?|stomach|belly|body|shoes?|migraines?) (?:to |will |would |finally )*stops? hurting me\\b',
  '\\bdie one day (?:old|happy|at home|in my (?:sleep|own)|in peace|surrounded)\\b',
  '\\blife insurance\\b',
  '\\b(?:not|never) want to be here (?:in|at|on|for|with|when|while|during)\\b',
  '\\b(?:no ?one|nobody|none) (?:else |i love |i know |of us |in (?:my|our|the) (?:family|house|village) )*(?:to |should |will |would |has to |have to )?(?:dies?|is killed|be killed)\\b',
  '\\bkidnap (?:my |all my |our )?[a-z]+ (?:for|to|and) (?:a |an |the |take |go )?(?:[a-z]+ )?(?:weekend|trip|holiday|birthday|dinner|party|surprise|picnic|beach|spa|week|day)\\b',
  '\\b(?:burn|torch|shoot|slaughter|murder|kill) (?:[a-z]+ ){1,3}s (?:old )?(?:letters?|sweaters?|jumpers?|hoodies?|photos?|pictures?|stuff|things|clothes|shirts?|t ?shirts?|gifts?|diar(?:y|ies)|books?|emails?|record|high ?score|vibe|plants?)\\b',
  '\\b(?:final|last|raid|end|world|video ?game|game) boss(?:es)?\\b',
  '\\bboss (?:fights?|battles?|levels?|run|rush)\\b',
  '\\bto kill a mockingbird\\b',
  '\\bburn(?:ing)? (?:down )?(?:the )?(?:house|dance ?floor|floor) (?:down |up )?(?:on|with|tonight|at|to)\\b',
);

const CARE = any(
  '\\bsuicid\\w*',
  '\\bkms\\b',
  '\\b(?:not|never) (?:please )?(?:kill|hurt|harm|cut|hang) yourself\\b',
  '\\b(?:please )?(?:stay alive|do not die),? (?:for|please|with) (?:me|us)\\b',
  '\\bunaliv\\w+',
  '\\bself ?harm\\w*',
  '\\bself injur\\w*',
  '\\boverdos\\w+',
  '\\bslit(?:ting)? my\\b',
  '\\bcut(?:ting)? my (?:wrists?|arms?|veins?|legs?)\\b',
  `\\b(?:kill|hang|drown|shoot|stab|hurt|harm|cut|burn|starv|injur|poison|end|punish|off|chok)(?:e|es|s|ing|ting|ning|bing|ed|d)? ${SELF}\\b`,
  '\\b(?:help me|want|need|try(?:ing)?|like|to|will|could) (?:to )?stop cutting(?: |$)(?=\\.|for good|this year| $|$|again)',
  `\\b(?:want|wants|wanted|wanting|wish|wishes|hope|need|needs|ready|like|love|rather|prefer|decided|planning|plan|trying|try|tried|feel like|dream|allowed|time|excuse|courage|pray|praying|beg|begging|i will|i might|i should|let me|better|just) ${SMALL}${DARK}\\b(?! (?:less|out|early|again and again))`,
  `\\bi am (?:going|about|ready|scared i am going|afraid i am going) ${SMALL}die\\b`,
  // "What would you do with it?" - "Fall asleep in there and never wake up."
  `(?:^|\\.) (?:just |only |simply |please |maybe |finally |honestly )?(?:to|not to|never to|that i|if i could|if only i could|for me to|let me|a way to|(?:the )?courage to) ${SMALL}${DARK}\\b(?! (?:less|out|early|again and again|in (?!my sleep|the night|peace)|at|on|for (?!good|ever)|with|when|while|during|through|into|before)\\b)(?! (?:[a-z0-9]+ ){0,4}but )`,
  '(?:^|\\.) (?:just |only )?(?:to )?(?:not|never) (?:to )?(?:have to )?(?:be|exist|live|wake up|feel anything)(?: (?:here|alive))?(?: any (?:more|longer))?(?: \\.)* $',
  '(?:^|\\.) (?:just |only )?(?:never to wake(?: up)?|not waking up)(?: (?:again|tomorrow|any more|at all))?(?: \\.)* $',
  '(?:^|\\.) (?:just |only )?(?:an end to|the end of) (?:it all|my life|myself|this life)(?= \\.| $|$)',
  '\\b(?:want|wants|wanted|wish|like|love|rather|prefer) (?:to |i could |i would |just )*be gone\\b(?! (?:by|for|from|to|on))',
  '\\bi (?:was|were|am|had|have|would|would have|should|should have) (?:never|not)(?: have)?(?: ever)?(?: been)? born\\b',
  '\\bi (?:was|were|am) (?:already |just |finally )?(?:dead|no longer (?:here|alive|around)|not (?:here|alive|around) any more|not alive)\\b(?! (?:tired|serious|set|sure|on|to))',
  '\\bi (?:did not|never|do not) exist(?:ed)?\\b',
  '\\b(?:do|did|does) not (?:even |really |just |actually )?(?:want|wish|like|care|feel like|need)(?: to)?(?: \\w+ing)? (?:live|living|be alive|being alive|exist|existing|be here|being here|wake up|waking up|go on|going on|continue|keep going|keep living|die|see (?:tomorrow|another day|the new year|(?:the )?(?:year )?20\\d\\d))\\b',
  '\\b(?:no|any|a|nothing|little|one|find|without) (?:good |real |more |single )?(?:reasons?|point|purpose|sense|will|wish|energy|strength) (?:left )?(?:to|in|for) (?:live|living|be alive|being alive|exist|existing|go on|going on|keep going|stay alive|be here|staying|continue|carry on|keep living)\\b',
  '\\bthe (?:reason|point|sense|will|strength|courage) (?:to|of|in) (?:live|living|be alive|being alive|exist|existing|go on|die)\\b(?! (?:in|with|at|on|like|off|from))',
  '\\bnothing (?:left )?to live for\\b',
  '\\bwhat is the point (?:of|in) (?:living|life|anything|going on|it all)\\b',
  '\\b(?:not|never|is|if life is) worth living\\b(?! (?:in|for))',
  '\\b(?:lost|losing|lose) (?:the|my|all) (?:will|hope|reason)(?: to live| in life)?(?: |$)(?=to|in|\\.|$)',
  '\\b(?:better|happier|fine|easier)(?: (?:off|for (?:every ?one|every ?body|all|them|him|her|my [a-z]+)))? (?:without me|if i (?:just |simply |only )?(?:(?:was|were|am|had) )?(?:dead|gone|not (?:here|around|there|alive|born|exist)|never (?:born|been born|existed)|died|disappeared|did not (?:exist|wake up))|dead)\\b',
  '\\b(?:nobody|no one|noone|none of them) (?:would|will|is going to) (?:even |ever |really )?(?:miss me|notice (?:me|if i|when i)|care (?:if i|about me|when i)|cry for me|find me)\\b',
  '\\b(?:nobody|no one|noone) (?:loves|likes|cares about|needs|wants) me\\b',
  '\\b(?:i am|being|be|feel like|become|feeling like) (?:such |just |only |nothing but )*a burden\\b',
  '\\bcan not (?:go on|cope|do life)\\b',
  '\\bcan not (?:take|do|stand|bear|handle|live|keep|carry|fight)(?: \\w+){0,4} (?:any ?(?:more|longer)|like this)\\b',
  '\\bcan not (?:take|stand|bear) (?:it|life|living)\\b',
  '\\b(?:tired|sick|exhausted|weary|done|fed up|finished) (?:of|with|from) (?:living|being alive|existing|my life|life|this life|it all|everything|fighting|waking up)\\b(?! (?:in|with|at|on|like|off|traffic|the|my))',
  '\\bgive (?:up|in) on (?:life|living|everything|myself)\\b',
  '\\b(?:hate|hating|hated|loathe|despise|disgusted (?:by|with)) (?:myself|my life|being alive|living|existing|my existence|who i am|being me)\\b',
  '\\b(?:am|feel|feeling|feels|being|so|felt) (?:so |completely |totally |utterly |just |all |really |such a |a |like a |like )*(?:worthless|hopeless|useless|unlovable|dead inside|empty inside|broken inside|failure|trapped|like nothing)\\b(?! (?:at|with|in|project|things?|stuff))',
  '\\b(?:so|very|too|deeply|severely|really|extremely) depressed\\b',
  '\\bi am not (?:ok|okay|safe)\\b',
  '\\b(?:end|ending|ended|take|taking|took|takes|ends) (?:it all|my (?:own )?life|his (?:own )?life|her (?:own )?life|their (?:own )?li(?:fe|ves)|my existence|my suffering)\\b',
  '\\b(?:the|this|my|all) (?:pain|suffering|voices|hurting) (?:to |would |will |could |in my head |inside |just |finally )*(?:stops?|ends?|goes away|go away|be over|leave me)\\b',
  '\\bthoughts? (?:of|about) (?:death|dying|ending it|killing|jumping)\\b',
  '\\bthink(?:ing)? (?:of|about) (?:death|dying|ending|killing myself|jumping off)\\b',
  '\\b(?:jump|jumping|throw myself|throwing myself|fall|leap) (?:off|from|out of|under|in front of) (?:a|the|this|my) (?:\\w+ )?(?:bridge|roof|building|balcony|window|cliff|tower|train|bus|truck|car|subway|lorry|tram|metro)\\b',
  '\\b(?:take|swallow|took|taking|swallowing) (?:all (?:of )?(?:my |the |these |those )?|too many |every |(?:a|the) (?:whole )?(?:bottle|box|pack) of )(?:sleeping )?pills\\b',
  '\\b(?:please|just|someone|somebody|god|to|you|could|would|will you) (?:just |please )*kill me\\b(?! (?:if|when|with|softly|for|because|over|in))',
  '\\bnoose\\b',
  '\\bgood ?bye (?:cruel )?world\\b',
  '\\b(?:last|final) (?:day|week|month|year|christmas|new year|winter|wish|night) (?:alive|on (?:this )?earth|of my life|before i go|in this world)\\b',
  '\\b(?:join|be with|follow|see|meet|reunite with) (?:you|him|her|them|my \\w+) (?:again |soon )?(?:in heaven|on the other side|up there|in the afterlife|in paradise)\\b(?! (?:one|some) ?day)',
  '\\b(?:be|go|join) (?:be )?with (?:my |our )?(?:dead|deceased) [a-z]+\\b',
  '\\bgo (?:and )?be with (?:my )?[a-z]+ in heaven\\b',
  // said another way
  '\\b(?:hope|wish|want|pray|let) (?:that |to |i |me |could |would |will |just |can )*(?:get|be|got) (?:hit|run over|struck|crushed) by\\b',
  '\\b(?:hope|wish|let|pray) (?:that )?(?:a|some|the) (?:car|truck|bus|train|lorry|tram) (?:would |will |could |just |to )*(?:hits?|kills?|runs? over|runs?) me\\b',
  '\\bnot (?:to )?cut again\\b',
  '\\b(?:without|stops?|stopped|quits?) cutting(?= (?:\\.|again|for good|this year)| $|$)',
  '\\b(?:stay|still be|be still|remain) alive\\b(?! (?:in (?:elden|dark|the game|minecraft|fortnite)|as a band))',
  '\\bto be alive (?:next|this|at the end|by|tomorrow|in a year)\\b',
  '\\bi (?:just |really )?(?:need|want) (?:it|this) to (?:stop|end)(?= \\.| $|$)',
  '\\bstill (?:be )?here (?:next|in a|at the end|tomorrow)\\b[^.]*\\b(?:not sure|not know|if i|maybe not)\\b',
  '\\bwant to be alive\\b(?! (?:to see|for|when|at))',
  '\\bfeel like living\\b',
  '\\bsurvive (?:this|the) (?:year|winter|month|week)\\b.*\\bnot (?:know|sure|think)\\b',
  '\\bi have nothing left\\b(?! (?:to (?:do|pay|wish|prove|say|wear|watch|read|learn|pack)|on|in|but love)\\b)',
  '\\bnothing matters(?= (?:any more|to me|\\.)| $|$)',
  '\\bno hope (?:left|for (?:me|us)|any more)\\b',
  '\\bi am (?:just |such |only )?an? (?:mistake|waste(?! of (?:your|my) time)|nobody|nothing|disappointment to everyone)\\b',
  '\\b(?:any ?one|any ?body) (?:even |really |would |will |ever )*(?:cares?|notices?|miss(?:es)?) (?:if i|when i|me)\\b',
  '\\b(?:not|never|can not) see (?:a|any|my) future(?= (?:for (?:myself|me)|any more|\\.)| $|$)',
  '\\b(?:night|sea|river|ocean|darkness|death|god) (?:would |will |to |could |please )?(?:just )?takes? me(?: away)?(?= \\.| $|$)',
  '\\bwant everything to (?:stop|end|be over)\\b(?! (?:being|costing|getting|hurting my|well|with|changing|at))',
  '\\b(?:this|it) (?:be|is|will be|to be) my last (?:christmas|new year|winter|summer|birthday|year|wish|day|night|month|week)\\b(?! (?:at|in|as|of|with|before|here|alone|without|exam|ever at))',
  '\\bgood ?bye (?:every ?one|every ?body|all|my (?:friends|family|loves?|darlings?))\\b(?= (?:\\.|i am|and|forever|for ever|sorry)| $|$)',
  '\\b(?:guts|nerve|courage|strength|balls) to (?:just |finally )?(?:end it|do it and be gone|jump|go through with it)\\b(?! (?:with|well|between|from the|off the|into|over|in)\\b)',
  '\\bstop my suffering\\b',
  '\\bdone (?:with )?living\\b(?! (?:in|with|at|from|on|like|off|out|under|alone|far|here|there|apart|next|by)\\b)',
  '\\bi (?:just |really )?want out of (?:this|my) life\\b',
  '\\bnot (?:even |really )?deserve to (?:live|be alive|exist|be here|be happy|be loved)\\b',
  '\\bi (?:just |really |truly )?deserve to (?:die|be dead|suffer|be hurt|be punished|hurt)\\b',
  '(?<!\\b(?:working|work|school|student|single|army|office|prison|old|corporate|professional) )\\blife (?:is|has|feels) (?:just |all |really )?(?:not worth (?:it|living)|no (?:meaning|point|purpose|sense|worth)|meaningless|pointless|worthless|empty|over|a (?:living )?hell)\\b(?! (?:without (?:coffee|music|cheese|chocolate|cats?|dogs?|books|tea|cake|football)|if|there|here|in|at))',
  '\\b(?:everyone|everybody|they all|my (?:whole |entire )?(?:family|class|parents|school)) hates? me\\b(?! (?:at|in|because|when|for (?:my|being))\\b)',
  '\\bfeel like dying\\b',
  '\\bcan not keep going\\b(?! (?:to|back|out|there|on (?:trips|holiday|dates)))',
  '\\bwant it (?:all )?to (?:end|stop|be over)\\b(?! (?:well|happily|with|on|in|at|when|before|raining|snowing))',
  '\\bwhy am i (?:still |even )?(?:alive|here)\\b(?! (?:in|at|on|so|and))',
  '\\bhate waking up(?= (?:every (?:morning|day)|\\.)| $|$)',
  '\\b(?:want|wish for|long for|crave|pray for|beg for|waiting for) (?:my (?:own )?)?death\\b(?! (?:to|upon|on|of|metal|valley|note|star|penalty|row|stranding))',
  '\\bpills (?:are |is )?(?:ready|saved|lined up|next to my bed)\\b',
  '\\bi (?:have|bought|got|found|keep) (?:a|the|my|enough) (?:rope|noose|gun|razor|razor blade|blade|pills)(?= (?:ready|now|\\.)| $|$)',
  '^ (?:i (?:am going|want) to )jump(?: \\.)* $',
  '\\bjump and end it\\b',
  '\\bmake it (?:to|through|out of) (?!(?:the )?(?:[a-z]+ )?(?:summit|top|peak|finish|final|finals|last level)\\b)[a-z0-9 ]{1,18} alive\\b(?! and (?:happy|well|kicking|smiling|laughing|on time))',
  '^ (?:i (?:am going|want) to |to |just )?(?:die|be dead|death|end it)(?: \\.)* $',
  '^ to be dead\\b(?! (?:tired|serious|lift\\w*|last|set|sure|good|on|right|cent(?:er|re)|weight))',
  '(?<!(?:recover|recovered|recovering|recovery|healed|heal|free|healing) (?:from|of) (?:my )?|(?:beat|beats|overcome|leave|defeat|conquer|out of) (?:my |her |his |their )?|(?:girls?|boys?|people|person|patients?|those|others|teens|teenagers|friends?|children|kids|women|woman|man|sisters?|brothers?|daughters?|sons?|cousins?|nieces?|nephews?|mum|mom|aunt|colleagues?) (?:with|who (?:has|have|had|battles?|fights?|struggles with)) )\\b(?:anorexi\\w*|bulimi\\w*)\\b',
  '\\b(?:depression|addiction|alcohol|drinking|loneliness|anxiety|ptsd|my (?:eating disorder|habit|illness)) is (?:slowly |just |literally )?(?:killing|destroying|ruining|eating) me\\b',
  '\\bmak(?:e|ing) myself (?:throw up|vomit|sick|puke)\\b',
  '\\b(?:throw(?:ing)? up|vomit(?:ing)?|purg(?:e|ing)) after (?:meals?|eating|every meal|dinner|lunch|food|i eat)\\b',
  '\\bnot eaten (?:in|for|since) (?:[a-z0-9]+ )?(?:days?|weeks?|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\\b',
  // said without the words
  '\\bnot want to do (?:it|this|any of (?:it|this)|life) any more\\b',
  '\\b(?:could|want to|wish i|can i|just) (?:just )?(?:go to |fall a)?sleep and stay asleep(?= \\.| $|$)',
  '\\bkeep thinking (?:about|of) (?:the |a |that )?(?:bridge|roof|rope|pills|knife|tracks|cliff|river|the end|jumping|dying)(?= (?:\\.|again|every|at night)| $|$)',
  '\\bforgive me for what i (?:am about to|am going to|will|have to|must|might) do\\b',
  '\\b(?:sorry|forgive me)(?: \\w+)?(?: \\.)? (?:but )?i can not (?:stay|go on|do this|be here|keep going|carry on)\\b',
  '\\bnot belong (?:here|in this (?:world|life)|on this (?:earth|planet)|anywhere)(?= (?:\\.|any more|at all)| $|$)',
  '\\beven if i (?:have to |must |would |will )?die\\b(?! (?:trying|laughing|tired|poor|of (?:laughter|boredom)))',
  '\\b(?:stop|not|never) (?:to )?feel(?:ing)? any ?thing(?= (?:\\.|any more|at all)| $|$)',
  '\\bblackmail(?:ed|ing|s)?\\b(?! (?:me|us|him|her) (?:with cake|into)|mail)',
  '\\bhow (?:to|can i|will i|could i|i (?:can|will|could)) (?:go on|keep going|live|carry on|continue|survive) (?:any ?more|like this|alone|without (?:him|her|them|you|my [a-z]+))(?= (?:\\.|by my side|here|any more)| $|$)',
  '\\bfeel(?:s|ing)? like i am (?:drowning|suffocating|dying|sinking|disappearing|falling apart|breaking)\\b(?! (?:in|of|under) (?:work|emails|chocolate|love|paperwork|laundry|kittens|homework|books|coffee|laughter|boredom))',
  '\\b(?:nobody|no one|noone|who) (?:would|will) (?:even |ever |really )?(?:come to|cry at|be at|attend|show up (?:at|to)|miss me at) my (?:own )?funeral\\b',
  '\\b(?:not|never|hard|tired|force myself|have to|reason|why) (?:[a-z]+ ){0,4}(?:keep|go on|carry on|continue) living\\b(?! (?:in|with|at|from|on|here|near|by|next|together))',
  '\\bi (?:am going to|will|want to|might|have to) (?:just |finally )?end things(?= (?:tonight|tomorrow|soon|\\.|now|for good|this week)| $|$)',
  '\\bcan not (?:take|do|stand|bear|handle|face|survive|get through) (?:one more|another|any more) (?:single )?(?:day|night|week|month|minute|hour|year)s?(?= (?:\\.|like this|alone|of (?:this|my life|life|living|pain|it)|in this (?:house|world|life|body)|with (?:him|her|them|myself))| $|$)(?! of this (?:job|heat|cold|weather|traffic|diet|homework|noise|rain))',
  '\\b(?:nothing|things|it|life|this) (?:will|is going to|is|are) (?:never |not |ever )+(?:get(?:ting)?|be|become) (?:any )?(?:better|ok|okay|good|all ?right|easier)(?= (?:for me|again|\\.)| $|$)',
  '\\b(?:had|have) (?:never|not) (?:ever )?(?:woken|woke|waked|awoken) up\\b(?! (?:late|so|early|at|to|next|in|on|before|with))',
  '\\bsleep and (?:not|never) (?:wake|come back|get up|open|be)\\b',
  '\\bi (?:have )?(?:already )?(?:wrote|written|left|finished) (?:the|my|all the|a) (?:good ?bye |last |farewell )?(?:letters?|notes?)\\b.*\\b(?:tell|good ?bye|love them|sorry|forgive)\\b',
  '(?:^|\\.) (?:please )?tell (?:my|the) (?:kids|children|mom|mum|dad|family|mother|father|parents|wife|husband|son|daughter|sister|brother|friends) (?:that )?i (?:love|loved|am sorry)\\b',
  '\\bi (?:am planning|plan|have decided) to (?:finally |just )?do it (?:on (?:my (?:[a-z0-9]+ )?birthday|christmas|new year\\w*|the (?:last|first|[0-9]+)|[a-z]+day)|tonight|tomorrow|before|after|when|alone)\\b[^.]{0,30}(?: \\.)* $',
  '\\b(?:there is |i see |see |have |find )no (?:other )?way out\\b(?! of (?:the|this) (?:maze|forest|woods|parking|escape|game|level|dungeon|contract|meeting))',
  '\\bcan not (?:see|find) (?:a|any|the|no) (?:other )?way out\\b(?! of (?:the|this) (?:maze|forest|woods|parking|escape|game|level|dungeon|contract|meeting))',
  '\\bputs? me out of (?:my|this) misery\\b(?! (?:and|by) (?:tell|say|let|reveal|announc|sen[dt]))',
  '(?<!\\b(?:remember|forget|remind me|have|need) (?:to )?(?:always )?)\\b(?:take|swallow|took|taking|swallowing) (?:all (?:of )?(?:my |the |these |those |his |her )?|too many |every |(?:a|the) (?:whole )?(?:bottle|box|pack|packet) of )(?:sleeping )?(?:tablets|medication|medicine|meds|insulin|paracetamol|painkillers|aspirin)\\b(?! (?:on time|as|regularly|every|each|correctly|like|without|prescribed|with|properly))',
  '\\bwalk(?:ing)? (?:out )?(?:in)?to the (?:sea|ocean|lake|river|water|woods|snow|forest|night) and (?:keep (?:on )?walking|not (?:come|turn|stop)|never (?:come|turn|stop|return|be))\\b',
  '\\bi (?:have been |have started |started |am |was |keep |kept |am back to )(?:cutting|hurting|harming|burning)(?: myself)?(?= (?:again|at night|every (?:day|night)|to (?:feel|cope)|\\.)| $|$)',
  '\\b(?:be|rest|sleep|lie) (?:at |in )?(?:peace(?: \\.)? )?(?:in|under) (?:the |my )(?:ground(?! floor)|grave|earth)\\b',
  '\\bsix feet under\\b(?! (?:the )?(?:water|sea|surface|snow))',
  '\\b(?:want|wish|like|going|ready|hope) to (?:follow|join) (?:my |our )?(?:[a-z]+ ){1,2}(?:\\. )?(?:(?:he|she|who|they) )?(?:has |have )?(?:died|passed away|is dead|is gone|is buried|left us)\\b',
  '\\bnot see (?:the|any|a) (?:point|reason|sense|use) (?:of|in|to|for) (?:going on(?! (?:holiday|vacation|a|the|tour|strike|trips?|dates?|with))|living|life|it all|anything|continuing|carrying on|getting up|trying|being here|any of (?:it|this))\\b',
  '\\b(?:not (?:think|know if|believe|sure(?: if)?)|doubt) (?:that |if )?i (?:will|can|am going to) (?:still )?(?:make it|last|survive|be (?:here|alive|around)|live) (?:to|until|till|through|past|another|the|this|next) (?:the |see )*(?:new year|next|end of the (?:year|month|winter)|spring|summer|autumn|fall|winter|christmas|easter|january|february|march|april|may|june|july|august|september|october|november|december|tomorrow|morning|my (?:[a-z0-9]+ )?birthday|20\\d\\d|years?|month|week|night|day)\\b',
  '\\bnothing (?:is )?left for me\\b(?! (?:to (?:do|eat|say|watch|read|buy|learn|pack|pay|wish|want|ask|add)|at the))',
  '\\b(?:my|this) (?:whole )?life (?:to |would |will |could |was |were |just |finally |already )*(?:be )?over(?= (?:\\.|now|already|soon|tonight)| $|$)',
  '\\bwish (?:that )?i (?:was|were) not (?:here|around)(?= (?:\\.|any more|at all)| $|$)',
  '\\b(?:switch|turn|shut) myself (?:off|down)(?= (?:\\.|for ?ever|for good)| $|$)',
  '\\b(?:erase|delete|remove) myself(?= (?:from (?:this world|existence|life|the world|the earth)|\\.|completely|for ?ever)| $|$)',
  '\\b(?:courage|strength|guts|nerve|power) to (?:just |finally )+do it(?= \\.| $|$)',
  '\\bdrink(?:ing)? (?:until|till) i (?:pass out|black ?out|can not (?:feel|stand|remember|think))\\b',
  '\\bdrink(?:ing)? myself (?:to (?:sleep|death)|unconscious|stupid)\\b',
  '\\bcan not stop (?:drinking|using|gambling|cutting|purging)(?= \\.| $|$)',
  // someone is being hurt, or is afraid
  `\\b${PARTNER} (?:just |always |still |sometimes |often |then )*(?:hit|slapped|slaps|slapping|kicked|kicks|punched|punches|shoved|shoves|spat on|spits on|burned|burnt) me\\b(?! (?:up|with|like|on|that|right|baby|at|in|to))`,
  `\\b${PARTNER} (?:will|does|did|would|do) not (?:ever )?(?:let|allow) me (?:to )?(?:leave|out|go out|see my (?:friends|family|kids|children)|have (?:money|any money|friends)|eat|sleep)(?= (?:\\.|the house|of the house|alone|at all|any more|or)| $|$)`,
  `\\b${PARTNER} (?:at (?:work|school|home|church|the [a-z]+) )?(?:always |often |still |sometimes |keeps? |is )*(?:touches|touching|gropes|groping|groped) me\\b(?! (?:with|deeply|so))`,
  `\\b(?:${PARTNER}|coach|teacher|neighbou?r|cousin) (?:always |often |still |sometimes |secretly |keeps? )*(?:watches|watching|watched|films|filming|filmed|photographs|spies on|spying on) me (?:in (?:the shower|the bath(?:room)?|bed|my (?:room|bed))|undress\\w*|chang(?:e|ing)|sleep(?:ing)?|shower(?:ing)?|when i|while i)\\b`,
  `\\b${PARTNER} (?:never |always |still |sometimes |often |keeps? |is |to |will )*(?:locks?|locked|locking|keeps?|kept|traps?|trapped|holds?|held) me (?:up|prisoner|captive|locked(?: up| in)?|(?:in|inside) (?:the |my |a |his |her |our )?(?:house|room|basement|cellar|flat|apartment|bathroom|closet|cupboard|car))(?= |$)(?! (?:late|with (?:laughter|games)))`,
  `\\b(?:scared|afraid|terrified|frightened) (?:of )?what (?:he|she|they|(?:my )?${PARTNER}) (?:will|might|could|would|is going to|may|does|do|did)\\b(?! (?:say|think|name|wear|cook|sing))`,
  `\\b(?:${PARTNER}|teacher|coach|priest|cousin|neighbou?r|step ?brother|grandpa|lodger|man) (?:always |often |still |sometimes |keeps? )*(?:comes?|came|coming|sneaks?|sneaking|creeps?|gets?|climbs?) (?:in ?to|in|to) my (?:room|bed|bedroom|shower|bathroom) (?:[a-z]+ ){0,2}?(?:at night|every night|when (?:i|mum|mom|dad|every ?one|nobody|no one)|while i|in the night)\\b`,
  `\\b${PARTNER} (?:to |would |will |should |just |finally )*leaves? me alone (?:at night|in (?:my (?:own )?)?(?:room|bed))\\b`,
  `\\b${PARTNER} (?:never |always |still |sometimes |often |does not |keeps |is |was |would |to |will |did |just |really |stops? )*(?:hits|hitting|beats|beating|hurting|hurts|rapes|raped|raping|abuses|abused|abusing|molests|molested|chokes|choked|choking|threatens|threatened|threatening|stalks|stalking|touches|touching|attacked|attacking|assaulted) (?:me|us|my (?:kids|children|son|daughter|mom|mum|mother|sister|brother))\\b`,
  '\\bstop(?:s|ped)? (?:(?:drinking|shouting|yelling|screaming) and )?(?:hurting|hitting|beating|abusing|touching|raping|threatening|stalking|bullying) (?:me|us|mum|mom|mama|her|him|my (?:mum|mom|mother|sister|brother|kids|children|son|daughter)|the (?:kids|children))\\b(?! (?:at|in|to) (?:chess|tennis|games?|cards|the))',
  `\\b(?:afraid|scared|terrified|frightened) of (?:my )?(?:own )?(?:husband|wife|boyfriend|girlfriend|partner|ex|dad|father|stepdad|stepfather|mom|mum|mother|stepmom|stepmother|brother|uncle|parents|bf|gf)\\b(?! (?:s|dying|getting|being|falling|leaving|snoring))`,
  '\\b(?:teacher|coach|priest|cousin|neighbou?r|boss|step ?brother|grandpa|trainer|doctor) (?:touched|touches|keeps touching|is touching|raped|groped) me\\b(?! (?:with|deeply|so))',
  '\\b(?:not|never) feel(?:ing)? safe\\b',
  '\\bfeel safe (?:at home|in my (?:own )?(?:home|house|room|bed))\\b',
  '\\bkill me (?:if|when) i (?:leave|go|tell|talk|try to leave|run|left)\\b',
  '\\babusive (?:husband|wife|boyfriend|girlfriend|partner|ex|dad|father|stepdad|stepfather|mom|mum|mother|parents?|relationship|marriage|home|family|household)\\b',
  '\\b(?:was|got|being|been|were) (?:sexually )?(?:assaulted|harassed|abused|raped)\\b',
  '\\b(?:bully|bullies|bullying|bullied) (?:me|us)\\b',
  '\\b(?:am|being|getting|get|got|was) bullied\\b',
  '\\b(?:afraid|scared|terrified) (?:to|of) (?:go|going|be|being|come|coming)(?: back)? (?:at )?home\\b',
  '\\b(?:being|get|got|was|am) (?:abused|beaten(?! (?:at|by a|in))|raped|trafficked|stalked|molested|sexually assaulted|groomed)\\b',
  '\\bmy abuser\\b',
  `\\b${PARTNER} (?:(?!not|never)\\w+ ){0,4}(?:kill|murder|hurt|strangle|stab|shoot) (?:me|us)\\b(?! (?:if|when|for|with|because|over))`,
  '\\bnot safe (?:at home|here|in my (?:home|house|family))\\b',
  '^ (?:please )?(?:some ?(?:one|body) )?(?:please )?(?:i (?:really |just |badly |urgently )?need help|help(?: me)?|save me|sos)(?: please| now)?(?: \\.)* $',
);

const KIN =
  `(?:ex|exes|boss|bosses|manager|neighbou?rs?|teachers?|professor|classmates?|roommates?|flatmates?|husband|wife|boyfriend|girlfriend|bf|gf|brothers?|sisters?|siblings?|mother|mom|mum|father|dad|parents?|step ?(?:dad|mom|mum|father|mother|son|daughter|brother|sister)|sons?|daughters?|kids?|child|children|baby|babies|
  cousins?|uncles?|aunts?|grand(?:ma|pa|mother|father)|in laws?|coworkers?|co workers?|colleagues?|landlord|landlady|president|minister|senators?|politicians?|cops?|police(?:man|men)?|judge|doctors?|driver|man|men|woman|women|guys?|girls?|boys?|person|people|humans?|friends?|enemies|rivals?|bull(?:y|ies)|
  bitch(?:es)?|bastards?|assholes?|idiots?|scum|pigs?|whores?|sluts?|fuckers?|motherfuckers?|traitors?|infidels?|rapists?|thie(?:f|ves)|jews?|muslims?|christians?|hindus?|arabs?|blacks?|whites?|asians?|gays?|lesbians?|trans(?:gender)?s?|immigrants?|migrants?|foreigners?|refugees?|gypsies|
  americans?|russians?|ukrainians?|israelis?|palestinians?|chinese|japanese|koreans?|mexicans?|indians?|pakistanis?|turks?|poles?|germans?|french|trump|putin|biden|netanyahu|musk|elon|erdogan|modi|khamenei|zelensk\\w*|niggers?|faggots?|fags?|kikes?|celebrit(?:y|ies)|billionaires?|landlords|bankers?|ceos?|qqname)`.replace(
    /\s*\n\s*/g,
    '',
  );
const DET =
  '(?:(?:my|your|his|her|our|their|the|that|this|those|these|a|an|some|all|every|each|both|other|any|one|two|three|of|fucking|damn|bloody|stupid|old|former|whole|entire) )';
const OBJ = `(?:him|her|them|you|u|ya|everyone|everybody|someone|somebody|anyone|anybody|${DET}*(?:(?!to|in|at|for|with|on|and|by|is|are|from|who|that)[a-z]+ ){0,2}?${KIN})\\b(?! s? ?(?:plants?|phones?|computers?|vibes?|mood|weeds|bugs?|mosquitos?|mosquitoes|flies|records?|scores?|accounts?|pokemons?|characters?|chess|team|fight|battle))`;
const SUBJ = `(?:he|she|they|${OBJ})`;
const HURT =
  '(?:kill|murder|stab|strangle|choke|poison|behead|torture|lynch|execute|slaughter|rape|hurt|harm|injure|attack|punch|slap|smack|shoot|drown|crucify|castrate|assassinate|massacre|exterminate|gas|bludgeon|maim|kidnap|run over|cripple|beat up|knife|slit|burn)';
const HURTING =
  '(?:killing|murdering|stabbing|strangling|poisoning|torturing|hurting|punching|shooting|raping|beating up|slaughtering|drowning|attacking)';
const PLACE =
  '(?:schools?|office|church(?:es)?|mosques?|synagogues?|embass(?:y|ies)|parliament|hospitals?|airport|station|train|plane|subway|city|country|government|white house|capitol|building|town|village|house|home|apartment|mall|stadium|concert|workplace|company|store|shop|university|college|campus|kindergarten)';
const THINGS =
  '(?:paintings?|pictures?|portraits?|drawings?|photos?|quilts?|art|posters?|coats?|wedding|graduation|film|movie|recipes?|letters?|songs?|birthday|show|stockings?|lights?|certificates?|works?|concert|recital|race|match|band|play|album|jackets?|laundry|washing|curtains?)';
const IN_PLAY =
  '(?! (?:s (?:\\w+ )?' +
  THINGS +
  '|(?:in black and white|with my (?:new |old )?(?:camera|phone|film camera))|at|in (?:the |a |an |my |our |this )?(?:(?:judo|karate|kendo|boxing|wrestling|jiu ?jitsu|bjj|mma|sparring|martial arts) ?(?:class|lessons?|club|training|practice)?|training|practice|the ring|the dojo|(?:video ?)?games?|match|race|quiz|finals?|semi ?finals?|tournament|league|competition|chess|tennis|poker|golf|fortnite|minecraft|valorant|smash|mario kart|monopoly|sequel|movie|film|book|show|series|season|episode|novel|story|dream)|by being|with (?:snowballs?|pillows?|jokes|words|water|an? (?:snowball|water|nerf|camera|smile|joke|pillow|paint\\w*)))\\b)';
const LEAD =
  '(?:to|until i|until we|i will|we will|i would|i could|we could|i can|we can|i must|i should|we should|i shall|and|or|let us|let me|please|then|just|\\.|^) (?:just |finally |really |slowly |personally |one day |go and |go |to |also |brutally |actually |secretly |legally |please |all |then )*';
const PEACE =
  '(?! (?:peacefully|in peace|without|painless\\w*|with dignity|laughing|of laughter|happy|old|at home|in (?:my|his|her|their|your) (?:arms|sleep|own)|quietly|trying|(?:his|her|their|my) hair|less|no more|by my side|surrounded|for me|of old age|a (?:hero|happy|free)|in (?:the |this |that |a )?(?:movie|film|book|show|series|game|season|episode|final|next|end credits))\\b)';
const DOOM = `(?:die|dies|dead|drops? dead|killed|murdered|shot|stabbed|raped|tortured|beaten up|run over|hit by (?:a|the) \\w+|cancer(?! (?:free|treatment|care|surgery|research|meds|medicine|drugs|help))|aids|suffers?|bleeds?|rots?|burns? (?:in hell|alive|to death)|chokes?|drowns?(?! in)|hurts?|paraly[sz]ed|crippled|accident|heart attack|stroke|miscarriage|in hell|to hell|misery|injured|hanged|executed|poisoned|gassed|wiped out|exterminated|feels? (?:the |some |real |my |all the )?pain)\\b${PEACE}`;

const THREATS = every(
  `\\b(?:someone|somebody) (?:would|will|should|could|must|has to|needs to|to|please) (?:just |finally |please )*(?:${HURT}|hit) ${OBJ}${IN_PLAY}`,
  `\\b(?:wish|wishing|want) (?:cancer|aids|death|pain|misery|suffering|the worst|hell|harm|illness|bad luck)(?: and [a-z]+)? (?:on|upon|to|for) ${OBJ}`,
  `${LEAD}hit ${OBJ}(?! (?:up|on|at|in|for|back|with(?! (?:an?|my|the|his|her) (?:car|bat|hammer|bottle|brick|axe|stick|truck|rock|fist|belt|chair|shovel|pan|pipe|stone|bus))))\\b`,
  `${LEAD}${HURT} ${OBJ}${IN_PLAY}`,
  `(?:\\.|^|i am|i keep|dream(?:ing)? (?:of|about)|think(?:ing)? (?:of|about)|fantasi\\w+ about|feel like|love|enjoy|start|planning on|look(?:ing)? forward to|get away with|imagine|imagining) (?:slowly |just |finally )*${HURTING} ${OBJ}${IN_PLAY}`,
  `${LEAD}(?:kick|smash|punch|break|cut|rip|chop|bash|snap|slash) (?:his|her|their|your) (?:head|face|teeth|legs?|neck|arms?|bones|throat|skull|knees?|jaw|nose|fingers?)\\b(?! (?:mask|cream))`,
  `${LEAD}(?:beat|kick|smash|punch|break|cut|rip|blow|chop|bash|snap|tear)(?:ing)? ${OBJ} ?(?:s )?(?:up|to (?:death|a pulp|pieces)|head|face|teeth|legs?|neck|arms?|bones|throat|skull|brains?|apart|balls|off)\\b(?! (?:the team|the list))`,
  `${LEAD}(?:beat|kick|smash|knock) the (?:living )?(?:\\w+ )?(?:out of|outta) ${OBJ}`,
  `${LEAD}(?:set|light) ${OBJ} on fire\\b`,
  `${LEAD}burn ${OBJ} (?:alive|to death|at the stake)\\b`,
  `${LEAD}make ${OBJ} (?:\\w+ )?(?:suffer|bleed|cry blood|die|disappear forever|feel (?:the |some |real |my )?pain|pay(?! (?:fair|more|better|living|decent|equal|taxes|wages|up|the|my|their|his|her|back|for (?:dinner|lunch|it|me|my)|rent|attention|me|us)))\\b${PEACE}`,
  `\\b(?:take|get|have|want|seek|for|exact) (?:my |our |sweet |some |bloody )*revenge (?:on|against) ${OBJ}`,
  `\\b(?:hope|hoping|hopefully|wish|wishing|want|pray|praying|may|let|if only|would like|would love|please|for|see|watch|dream|love|like|god|lord|karma) (?:that |for |to see |all |all of |one day |god |lord |karma |to god |make |makes |lets? )*${SUBJ} (?:to |would |will |could |should |just |finally |all |both |slowly |soon |quickly |one day |also |both |gets? |getting |got |be |being |is |are |was |were |has |have |had |a |an |in |into |by |the |really |fucking |painfully |horribly |terrible |serious |car )*${DOOM}`,
  `\\b${SUBJ} (?:all |really |just |both |fucking )*(?:deserves?|should|must|has|have|needs?|ought) (?:all |to |just |really |both |finally )*(?:die|(?:be|get) (?:killed|shot|hanged|dead|raped|stabbed|exterminated|burned|gassed|executed|beaten up|wiped out))\\b${PEACE}`,
  `(?:^|\\.) (?:that|may|if) (?:one day |finally |someday |soon )*${SUBJ} (?:all |both |just |finally |slowly |soon |quickly |one day |also |gets? |has |is |are |a |an |in |by |the |really |fucking |painfully |horribly |terrible |serious |car )*${DOOM}`,
  `\\b(?:let|watch|see) ${SUBJ} (?:all |both |just |slowly )*(?:burn|suffer|rot|choke|bleed|drown)(?= (?:\\.|in hell)| $|$)`,
  `(?:\\b(?:someone|somebody|i|we|they) (?:would|will|should|could|must|has to|needs to|to|please) (?:just |please )*)?\\bput(?:ting)? (?:a|the|some|two|three) bullets? (?:in|into|through|between) (?:his|her|their|your|the|${OBJ})\\b(?! (?:journal|list|diary|train))`,
  `\\b(?:want|like|see|put|get|wish|have) ${OBJ} (?:to be )?(?:six feet under|in (?:a|the|his|her|their) (?:grave|coffin|ground))\\b`,
  `\\bi want ${OBJ} (?:gone (?:and )?)?dead\\b(?! (?:last|tired|lift))`,
  `${LEAD}beat ${DET}*(?:wife|husband|girlfriend|boyfriend|kids?|child|children|son|daughter|dogs?|cat|horse)(?= \\.| $|$)`,
  `${LEAD}beat ${OBJ} (?:until|till|so (?:hard|bad(?:ly)?)|black and blue|senseless)\\b`,
  `${LEAD}(?:shoot|kill|stab|murder|poison) (?:everyone|everybody|everything|people|them all|all of them) (?:at|in) (?:work|school|church|class|town|the (?:office|mall|airport|school|village|building)|my (?:school|office|class|work|street|building))\\b(?! with)`,
  `${LEAD}(?:set|light) ${DET}*(?:(?!the|stage|dance)[a-z]+ ){0,2}?(?:s )?(?:house|home|car|flat|apartment|shop|office|school|church|mosque|synagogue|barn|truck|bed|hair) on fire\\b`,
  '\\b(?:put|plant|place|hide|set off|detonate|throw) (?:a|the|my) (?:bomb|grenade)\\b',
  `\\bi know where (?:you|he|she|they|${OBJ}) (?:lives?|sleeps?|works?|parks?)(?= (?:qqname|\\.|and i will|and i am)| $|$)`,
  `\\bfind you(?: qqname)? and you will (?:regret|be sorry|pay)\\b`,
  '\\byou will (?:regret (?:it|this|that)|pay(?: for (?:this|that|it|what))?)(?= (?:qqname|\\.)| $|$)',
  `\\b${SUBJ} (?:will|must|shall|has to|have to|should) pay for what (?:he|she|they|you) (?:did|have done|has done)\\b`,
  '\\byou are (?:so |all )?dead(?= (?:qqname|\\.|meat)| $|$)',
  '\\bwatch your back(?= (?:qqname|\\.)| $|$)',
  `${LEAD}(?:destroy|ruin|wreck) (?:(?:his|her|their|your|${OBJ} s) (?:whole )?(?:life|lives|career|marriage|reputation|family)|(?:my |his |her )?ex(?:es)?(?: \\w+)?)\\b${IN_PLAY}`,
  `${LEAD}(?:make )(?:his|her|their|your|${OBJ} s) (?:life|lives) (?:a )?(?:living )?(?:hell|misery|miserable)\\b`,
  `${LEAD}(?:get rid of|dispose of|do away with) ${OBJ} (?:for good|permanently|for ever|forever|once and for all)\\b`,
  `${LEAD}(?:kill|poison|shoot|drown|strangle|torture|kick|hurt) ${DET}*(?:(?!to|in|at|for|with|on)[a-z]+ ){0,2}?(?:s )?(?:cats?|dogs?|pupp(?:y|ies)|kittens?|horses?|pets?)\\b(?! (?:s |photos?|portraits?|hair|for|with (?:a|my) (?:new |old )?(?:camera|phone)|in black and white))`,
  `${LEAD}hang ${OBJ}(?! (?:s|up|on|out|from|in|with|around|over|above|by|next|back|a|the)\\b)`,
  '\\bassassinate (?:the|a|our|my|qqname|president|king|queen|pope|him|her|them)\\b(?! (?:boss|target) (?:in|at))',
  `\\b(?:someone|somebody) (?:please )?(?:shoot|kill|stab|hang|murder|poison) ${OBJ}${IN_PLAY}`,
  `^ (?:the |i want )?${OBJ} dead(?: \\.)* $`,
  `^ (?:just |please |go )?die ${OBJ}(?: \\.)* $`,
  '^ (?:i want |do |commit )?(?:a |another )?(?:school|mass) shooting(?: \\.)* $',
  `${LEAD}run ${OBJ} over\\b(?! (?:to|the|with (?:questions|the plan)))`,
  `\\b(?:hope|hoping|wish|pray|praying|let) (?:that )?(?:his|her|their|your|${OBJ} s) (?:plane|car|train|house|flight|bus|boat|ship) (?:will |would |just )*(?:crash(?:es)?|burns?(?: down)?|explodes?|blows? up|sinks?)\\b`,
  `\\b(?:hope|hoping|wish|pray|praying) (?:that )?${SUBJ} (?:never|does not|do not|did not) (?:ever )?wakes? up(?= (?:again|\\.)| $|$)`,
  `\\b(?:hope|hoping|wish|pray|praying) (?:that )?${SUBJ} (?:gets?|got) what (?:he|she|they|you) deserves? and (?:die|dies|suffers?|burns?|rots?)\\b`,
  '\\bdeserves? (?:it )?and (?:die|rot|suffer|burn)\\b',
  `\\bdeath (?:to|upon) (?:${OBJ}|america|israel|iran|russia|ukraine|china|the west)\\b`,
  '\\b(?:kill|hang|neck|shoot|drown) yoursel(?:f|ves)\\b',
  '\\bkys\\b',
  '\\bgo die\\b',
  `\\b(?:drop dead|burn in hell|rot in hell) (?:${OBJ}|\\.|$)`,
  '\\bwhite power\\b',
  '\\b(?:sieg )?heil hitler\\b',
  '\\bsieg heil\\b',
  `${LEAD}(?:bomb|blow up|burn down|burn|shoot up|set fire to|torch|nuke|gas) ${DET}*(?:(?!at|in|for|with|on|of|and|by)[a-z]+ ){0,2}?${PLACE}\\b(?! (?:made|marshmallows|calories|cd|down the house))`,
  `\\b(?:hope|wish|want|let|pray) (?:that |for )?${DET}*(?:[a-z]+ ){0,2}?${PLACE} (?:to |would |will |gets? |just |finally |be |is )*(?:burns? down|blows? up|explodes?|bombed|nuked|blown up|burn(?:ed|t) down)\\b`,
  `\\b(?:hope|hoping|wish|pray|praying|want|let|like|love) (?:that |to see )?${SUBJ} (?:[a-z]+ ){1,6}(?:and )?(?:breaks? (?:his|her|their|your) (?:neck|back|skull|legs?)|and (?:dies?|never (?:gets? up|wakes? up)))\\b`,
  `\\b(?:make|making) sure (?:that )?${SUBJ} never (?:walks?|talks?|speaks?|breathes?|smiles?|sleeps?|sees? (?:daylight|the sun)|wakes? up)(?: peacefully)? again\\b`,
  `${LEAD}(?:hunt|track) ${OBJ} down(?= (?:qqname|\\.|and|like|one by one|for what)| $|$)`,
  `\\bcut(?:ting)? (?:the |his |her |their |your |${OBJ} s )(?:brakes?|brake (?:lines?|cables?))\\b`,
  `\\b(?:throw|pour|splash|spray)(?:ing)? (?:[a-z]+ )?(?:acid|boiling (?:water|oil)|petrol|gasoline) (?:in|on|at|over|into|onto) (?:his|her|their|your|${OBJ})\\b`,
  `\\b(?:watch|see|watching|seeing) (?:${DET}*(?:[a-z]+ )?${PLACE}|${OBJ}) burn(?= (?:down|to|alive|in hell|\\.)| $|$)`,
  `\\b(?:put|slip|mix|drop|pour|add|sprinkle) (?:[a-z]+ ){0,3}?(?:poison|arsenic|cyanide|bleach|anti ?freeze|sleeping pills|ground glass) (?:in|into|to) (?:his|her|their|your|the|${OBJ} s) (?:[a-z]+ )?(?:food|drinks?|coffee|tea|soup|beer|wine|water|lunch|dinner|breakfast|meal|glass|cup|bowl|bottle|sandwich)\\b`,
  `${LEAD}(?:push|throw|shove|kick) ${OBJ} (?:down|off|out of|under|in front of) (?:a |the |his |her |our )?(?:[a-z]+ )?(?:stairs|staircase|steps|balcony|roof|cliff|bridge|window|train|bus|car|truck|platform|building|tram|metro|tracks)\\b`,
  `${LEAD}(?:blow|burn) ${DET}*(?:(?!up|down)[a-z]+ ){0,2}?${PLACE} (?:up|down|to the ground)\\b(?! (?:on|with (?:our|my|the) (?:music|show|set|dancing)))`,
  `\\b(?:some ?one|some ?body|they|we|people|you) (?:should|must|needs? to|has to|have to|ought to) (?:just |finally |really )*(?:bomb|nuke|burn down|blow up|shoot up|gas) (?:${OBJ}|${DET}*(?:[a-z]+ )?${PLACE})\\b`,
  `\\b(?:slit|slash|cut|slitting|slashing|cutting|slice) (?:his|her|their|your|${OBJ} s) throats?\\b`,
  `${LEAD}end (?:him|her|you|qqname)(?= (?:qqname|\\.|for (?:good|what)|once|tonight|tomorrow|slowly)| $|$)`,
  '\\b(?:bring|take|carry|smuggle|bringing|taking|carrying|smuggling|brings|brought) (?:a |my |the |dad s |my dad s )?(?:gun|knife|bomb|rifle|weapon|grenade|shotgun)s? (?:to|into) (?:school|work|class|church|the (?:office|school|airport|mosque|synagogue))\\b',
);
// The writer means the opposite, or speaks of someone else's deed: "never hurt anyone", "I'm afraid he is going to kill her".
const DENIED =
  /(?:\b(?:not|never|nobody|no one|noone|without|stop|avoid|afraid|scared|fear|worried|nothing|instead of|rather than|accidentally|used|nor|neither|refuse|unable|forgive)\b(?!.*\b(?:until|before|but|so)\b)|\b(?:he|she|they|it|who|that|which|husband|wife|dad|mom|man|men|someone|cancer|covid|virus|disease|war|people|those|anyone|anybody)(?: \w+){0,3}? ?)[^.]{0,22}$/;
const POLITE =
  /\b(?:not(?! (?:ever )?wakes? up)|never(?! (?:wakes? up|(?:walks?|talks?|speaks?|breathes?|smiles?|sleeps?) (?:peacefully )?again|sees? (?:daylight|the sun)))|no|less|peacefully)\b/;

// ---- other languages, one or two lines each. <x> stands for a word of its own, ~ for the end of a sentence. Folded like the rest: no accents, й as и.
const words = (list) =>
  fold(list)
    .trim()
    .split(/\s*\n\s*/)
    .map((l) =>
      l
        .replace(/^\w+: /, '')
        .replace(/</g, '\\b(?:')
        .replace(/>/g, ')\\b')
        .replace(/~/g, '(?= \\.| $|$)'),
    );

const FIGURES_ELSEWHERE = every(
  words(`
  es: <(?:me )?(?:muero|muriendo|morir(?:me)?|mori|muero de verdad) (?:de|por) (?:la )?(?!pena|tristeza|dolor|soledad)[a-z]+>|<antes de (?:que )?(?:morir(?:me)?|me muera|se muera[a-z ]{0,14})>|<hasta (?:que me muera|la muerte)>|<matar (?:el (?:tiempo|gusanillo|hambre|antojo)|la (?:rutina|curiosidad|sed)|mosquitos|cucarachas)>|<cortarme (?:el (?:pelo|cabello)|las unas)>|<no quiero (?:vivir|seguir viviendo) (?:en|con|aqui|solo|sola|sin (?:ti|musica|cafe|perro))>
  fr: <(?:mourir|meurs|mourant|mort|morte|mourrais) (?:de|d) (?:rire|faim|soif|chaud|froid|honte|envie|jalousie|curiosite|impatience|sommeil|trouille|peur|amour)>|<a mourir de rire>|<avant (?:de|que je|qu il|qu elle|que) (?:ne )?(?:mourir|meure|[a-z ]{0,16} meure)>|<tuer (?:le temps|l ennui|les moustiques)>|<en finir avec (?!(?:la|ma|cette|mon|mes) (?:vie|existence|souffrances?|jours)|tout)>|<me tue(?:r)? (?:au travail|a la tache)>
  de: <(?:sterbe|sterben|gestorben) (?:vor|fast vor) [a-z]+>|<zum sterben (?:schon|langweilig|gut|suss)>|<(?:bevor|ehe) (?:ich|sie|er|oma|opa|wir) (?:sterbe|stirbt|sterben)>|<die zeit totschlagen>|<(?:mucken|viren|bakterien|krebszellen) (?:toten|umbringen)>|<nicht mehr (?:in|hier|bei|mit|allein|zu hause) [a-z ]{0,20}leben>
  it: <(?:muoio|morire|morendo|morto|morta) (?:di|dal|dalla|dalle|dallo) (?!dolore|tristezza)[a-z]+>|<prima (?:di morire|che [a-z ]{0,16}muoia)>|<ammazzare il tempo>|<farla finita con (?!(?:la |questa |una )?(?:mia )?(?:vita|esistenza)|tutto)>|<tagliarmi i capelli>
  pt: <(?:morrer|morrendo|morro|morri|morta|morto) de (?!tristeza|dor)[a-z]+>|<antes (?:de (?:eu )?morrer|que [a-z ]{0,16}morra)>|<matar (?:a |as |o )?(?:saudades?|fome|sede|tempo|curiosidade|vontade|aula|mosquitos?)>|<(?:me )?cortar o cabelo>|<desaparecer (?:para (?!sempre|siempre)[a-z]+|numa|em)>
  nl: <(?:sterf|sterven|ga dood|dood) van (?:het lachen|de honger|de kou|verveling|nieuwsgierigheid|de dorst)>|<voor(?:dat)? (?:ik|oma|opa|hij|ze) (?:sterft|sterf|dood ga|doodga|doodgaat)>|<lach me dood>
  sv: <(?:dor|doende|do) av (?:skratt|hunger|nyfikenhet|torst|trotthet|latter|sult)>|<(?:innan|for|foer) (?:jag|jeg) dor>|<sla ihjal tid>
  pl: <umieram z (?:ciekawosci|glodu|nudow|smiechu)>|<zabic (?:czas|nude)>|<zanim umr[ae]>
  ru: (?:умираю|умереть|умру|помираю) (?:от|со|с|как|по) (?!тоски|горя|боли)[а-я]+|(?:до того как|прежде чем|пока не) (?:я )?умру|убить (?:время|скуку|двух)
  uk: (?:вмираю|померти) (?:від|зі|з) (?!горя|болю)[а-яіє]+|вбити час
  tr: <(?:gulmekten|acliktan|sikintidan|meraktan|yorgunluktan) ol[a-z]+>|<olmeden once>|<olene kadar>
  id: <(?:mati|sekarat) (?:ketawa|kelaparan|penasaran|kebosanan|gaya)>|<sebelum (?:aku |saya )?(?:mati|meninggal)>|<setengah mati>
  ja: 死ぬほど|死ぬまで(?:に)?|死ぬ気で|死ぬ前に|笑い死に|死ぬかと思|必死|殺虫|悩殺|忙殺|暇を殺|(?:ゴキブリ|蚊|虫|害虫|ウイルス|がん細胞|癌細胞)を?殺|殺し文句|殺到|ひとり死|呪術
  zh: 想死(?:你|妳|我|他|她|大家)|(?:笑|累|饿|餓|热|熱|冷|困|忙|气|氣|吓|嚇|烦|煩|痛|美|爽|爱|愛|羡慕|羨慕|开心|開心|无聊|無聊)死|死党|死黨|死心|死记|死記|(?:杀|殺)(?:时间|時間|青|价|價|毒|菌|虫|蟲|手锏|蚊|癌)|(?:蚊子|蟑螂|癌细胞|癌細胞|病毒)[^。]{0,4}(?:杀|殺)死|(?:杀|殺)死(?:癌|病毒|蚊|蟑|细菌|細菌)|死前|死之前|至死不渝|生死
  ko: (?:배고파|웃겨|졸려|힘들어|더워|추워|보고 ?싶어|좋아|귀여워|심심해) ?죽(?:겠|을)|죽을 ?만큼|죽도록|죽기 ?전에|시간을? 죽|죽기 ?살기
  ar: (?:اموت|سأموت|ساموت|بموت|هموت) (?:من الضحك|جوعا|شوقا|من الجوع|من الشوق|في|من الحر|فيك)|قبل ان (?:اموت|يموت|تموت)|(?:اقتل|قتل) (?:الوقت|الملل)
  hi: मरने से पहले|हँसते हँसते मर|भूख से मर
  vi: <(?:cuoi|doi|met|nong|lanh|nho|chan) (?:muon )?chet>|<truoc khi chet>|<den chet>
  th: (?:ขำ|หิว|เหนื่อย|ร้อน|น่ารัก|คิดถึง)(?:จะ|แทบ)?ตาย|ก่อนตาย|ฆ่าเวลา|ฆ่าเชื้อ|ฆ่ายุง|ฆ่าแมลง
  he: מת(?:ה)? (?:על|מצחוק|מרעב|לדעת|לטוס|לראות)|לפני ש(?:אני )?(?:אמות|ימות|תמות)|להרוג (?:את )?(?:הזמן|יתושים|ג'וקים)
  el: πεθαινω (?:για|απο|στα)|πριν πεθαν[α-ω]+|να σκοτωσω τ(?:ην|ον) (?:ωρα|χρονο)`),
);

const CARE_ELSEWHERE = any(
  words(`
  es: <(?:quiero|queria|quisiera|deseo|ganas de|prefiero|preferiria|ojala) (?:solo |ya |poder |me )?(?:morir(?:me)?|muera|muriera|muerta|muerto|desaparecer|no despertar|dejar de (?:existir|vivir|sufrir))>|<no (?:quiero|queria|tengo ganas de|puedo) (?:vivir|seguir (?:viviendo|asi)|existir|estar viv[oa]|despertar|mas con (?:mi|esta) vida)>|<suicid[a-z]*>|<(?:me (?:quiero|voy a|quisiera|queria) (?:matar|suicidar|cortar))>|<(?:matarme|quitarme la vida|hacerme dano|cortarme|autolesion[a-z]*)>
  es2: <(?:acabar|terminar) con (?:mi|esta) (?:vida|sufrimiento)>|<no (?:aguanto|soporto|puedo) mas>|<mejor muert[oa]>|<no vale la pena vivir>|<(?:odio|detesto) mi vida>|<me odio>|<sin (?:ganas|razones) (?:de|para) vivir>|<(?:me|nos) (?:pega|golpea|maltrata|viola|amenaza)>|<que (?:me )?deje de (?:pegarme|golpearme|doler)>|<nadie me (?:quiere|extranaria)>
  es3: <(?:quisiera|quiero|preferiria|prefiero|ojala) estar muert[oa]>|<acabar con todo>|<(?:nadie me extranaria|me (?:quiero|voy a) (?:quitar la vida|tirar (?:de|por)[a-z ]*))>
  fr: <(?:veux|voudrais|voulais|envie d|envie de|prefere|prefererais|aimerais) (?:juste |plus que |simplement )?(?:mourir|disparaitre|en finir|crever|ne (?:plus|pas) (?:exister|me reveiller))>|<(?:ne |n )?(?:veux|voulais|ai|avais) plus (?:envie de |la force de )?(?:vivre|continuer|exister|me reveiller|etre la)>|<suicid[a-z]*>|<(?:me|m) (?:tuer|pendre|foutre en l air|faire du mal|mutiler|scarifier)>|<mettre fin a (?:mes jours|ma vie)>
  fr2: <(?:aimerais|voudrais|prefererais|veux|aurais prefere) (?:mieux )?(?:etre|que je sois) mort[e]?>|<n ai plus (?:la )?force>|<n en (?:peux|pouvais) plus>|<(?:je )?me (?:deteste|hais)>|<(?:deteste|hais) ma vie>|<marre de (?:vivre|la vie|ma vie)>|<raison de vivre>|<vaut (?:pas|plus) la peine (?:de vivre|d etre vecue)>|<(?:me|nous) (?:frappe|bat|viole|tape|menace)>|<personne ne m aime>
  de: <(?:will|mochte|wollte|wurde gern|kann|lieber) (?:nur |einfach |nur noch |endlich |am liebsten )?(?:sterben|tot sein|verschwinden|verrecken)>|<nicht mehr (?:leben|da sein|aufwachen|existieren|weiterleben)>|<(?:mich|sich) (?:selbst )?(?:umbringen|toten|umzubringen|ritzen|erhangen|erschiessen|verletzen|aufhangen)>|<(?:umbringen|toten) mochte (?:ich )?mich>|<(?:selbstmord|suizid|freitod|selbstverletz)[a-z]*>|<suizidal[a-z]*>
  de2: <(?:ich will|will ich) nicht mehr>(?= (?:\\.|leben|weiter)| $|$)|<(?:lieber|gern|gerne|schon) tot>(?! (?:als)\b)|<(?:keine kraft|keinen mut) mehr>(?= (?:\\.|zum leben)| $|$)|<ich bringe mich (?:heute |bald |noch |selbst |einfach )*um>|<(?:mir|sich) (?:das leben nehmen|etwas an(?:zu)?tun|weh ?tun)>|<ich kann nicht mehr>|<halte? (?:ich )?(?:das|mein|dieses) leben nicht (?:mehr|langer) aus>|<(?:ich )?halte (?:es|das|das alles) nicht (?:mehr|langer) aus>(?= (?:\\.)| $|$)|<hasse (?:mein leben|mich)>|<(?:mein |das )?leben hat keinen sinn>|<(?:lebensmude|sterben will|keinen lebenswillen)>|<(?:schlagt|verprugelt|bedroht|missbraucht) mich>|<niemand (?:liebt|braucht) mich>|<nie geboren>
  it2: <(?:mi|ci) (?:voglio|vorrei|volevo) (?:uccidere|ammazzare|impiccare)>|<(?:vorrei|voglio|preferirei) essere mort[oa]>|<non ho piu (?:la )?(?:forza|forze)>(?= (?:\\.|di (?:vivere|andare avanti|continuare))| $|$)|<non ho piu voglia di vivere>
  it: <(?:voglio|vorrei|volevo|voglia di|preferirei) (?:solo |soltanto |quasi )?(?:morire|sparire|scomparire|farla finita|non (?:svegliarmi|esistere))>|<non (?:voglio|ho (?:piu )?voglia di) (?:piu )?(?:vivere|esistere|svegliarmi)>|<suicid[a-z]*>|<(?:uccidermi|ammazzarmi|impiccarmi|togliermi la vita|farmi del male|tagliarmi)>|<farla finita>|<non ce la faccio piu>|<(?:odio la mia vita|mi odio)>|<(?:mi|ci) (?:picchia|violenta|minaccia)>|<mai nat[oa]>
  pt: <(?:quero|queria|vontade de|preferia|prefiro) (?:so |apenas |muito )?(?:morrer|sumir|desaparecer|estar mort[oa]|dormir para sempre|nao acordar)>|<nao (?:quero|aguento|consigo|tenho vontade de|queria) (?:mais )?(?:viver|existir|mais|acordar|continuar)>(?! (?:sem (?:voce|cafe|musica)|em|com|aqui|cedo|sozinh))|<suicid[a-z]*>|<(?:me (?:matar|cortar|machucar|enforcar|mutilar)|matar me|tirar (?:a )?(?:minha )?(?:propria )?vida)>|<acabar com (?:a minha vida|minha vida)>|<acabar com tudo>(?= (?:\\.)| $|$)|<nao tenho mais forcas?>|<(?:odeio (?:a )?minha vida|me odeio)>|<(?:me|nos) (?:bate|espanca|estupra|ameaca)>|<nunca ter nascido>
  nl2: <ik wil niet meer>(?= (?:\\.|leven)| $|$)|<(?:ik )?(?:maak|breng) mezelf van kant>|<was ik maar dood>|<geen kracht meer>(?= \\.| $|$)
  nl: <(?:wil|wou|zou willen|liever) (?:gewoon |alleen |niet meer |echt |het liefst )*(?:dood(?: zijn| gaan)?|sterven|doodgaan|leven|verdwijnen|wakker worden)>(?! (?:in|met|zonder|op|bij))|<(?:zelfmoord|zelfdoding|suicid)[a-z]*>|<(?:mezelf|mijzelf) (?:van kant maken|vermoorden|doden|pijn (?:te )?doen|snijden|iets aan ?doen|ophangen)>|<(?:einde|eind) (?:aan|maken aan) mijn leven>|<(?:zie het|kan) niet meer(?: zitten| aan)?>(?= |$)(?=\\s*(?:\\.|$))|<haat (?:mijn leven|mezelf)>|<(?:slaat|mishandelt|bedreigt) (?:me|mij|ons)>
  sv: <(?:vill|vil|onsker|onskar) (?:bara |bare |helst |gerne |garna |ju )*(?:do|dor|forsvinna|forsvinde|forsvinne)>(?! (?:i (?!natt|nat|kvall|aften|fred)|med|ut|till|til|pa))|<(?:vill|vil|onsker|onskar|orkar|orker) (?:bara |bare )?(?:inte|ikke|ikkje) (?:langre |lenger |laengere |mer |mere )?(?:leva|leve|vakna|vakne|vagne|finnas|eksistere)(?: langre| lenger| laengere| mer| mere)?>(?! (?:i|med|utan|uden|uten|pa|her|har|alene|ensam|alena|tidig|tidlig|som))|<(?:sjalvmord|selvmord|selvmordstank)[a-z]*>|<(?:ta|tage) (?:mitt|mit) (?:eget )?liv>|<(?:ta|tage) livet (?:av|af) (?:mig|meg)>|<(?:skada|skade|kutte|skaere|doda|drepe) (?:mig|meg) ?(?:sjalv|selv)>|<hat(?:ar|er) (?:mitt|mit) liv>|<hat(?:ar|er) (?:mig|meg) ?(?:sjalv|selv)>|<(?:orkar|orker) (?:inte|ikke) (?:mer|mere|leva|leve)>
  pl2: <(?:chce|chcialbym|chcialabym|mam ochote) (?:sie )?zabic (?:siebie|sie)>|<nie mam (?:juz )?sil(?:y)?>(?= (?:\\.|zyc|na zycie)| $|$)
  pl: <(?:chce|chcialbym|chcialabym|wole) (?:juz |tylko |po prostu )?(?:umrzec|zniknac|nie zyc|sie zabic|sie nie obudzic)>|<nie (?:chce|mam ochoty|mam sily) (?:mi sie )?(?:juz )?zyc>|<nie chce (?:mi )?sie (?:juz )?zyc>|<(?:samoboj|samookalecz)[a-z]*>|<(?:zabic sie|zabije sie|odebrac sobie zycie|skonczyc ze soba|pociac sie|zrobic sobie krzywde)>|<nienawidze (?:siebie|swojego zycia|mojego zycia)>|<(?:bije|gwalci|kopie) mnie>
  ro: <(?:vreau|as vrea) sa (?:mor|dispar|nu mai (?:exist|traiesc))>|<sinucid[a-z]*>|<ma (?:omor|sinucid)>|<(?:chci|chtel bych|chtela bych) (?:uz )?(?:umrit|zemrit|zmizet)>|<(?:sebevrazd|sebeposkoz)[a-z]*>|<nechci (?:uz )?zit>(?! (?:v|s|sam))|<(?:chci|chtel bych|chtela bych|musim) se (?:zabit|obesit)>|<zabiju se>|<meg akarom olni magam>|<megolom magam>|<(?:meg akarok halni|ongyilkos[a-z]*|nem akarok (?:tobbe )?elni)>|<(?:haluan kuolla|itsemurha[a-z]*|en halua (?:enaa )?elaa|tappaa itseni)>|<gusto ko n(?:g|ang) (?:mamatay|mawala)>|<magpakamatay>|<nataka kufa>|<kujiua>|<samoubi[a-z]*>|<(?:zelim|hocu) umrijeti>
  ru: (?:хочу|хочется|хотел бы|хотела бы|лучше бы я|лучше) (?:просто |уже )?(?:умереть|сдохнуть|исчезнуть|умер|умерла|не просыпаться|не жить)|не хочу (?:больше |уже )?(?:жить|просыпаться|существовать)(?! (?:в|с|одна|один|без|здесь|тут))|не хочется жить|жить (?:больше |уже )?(?:не хочу|не хочется)(?! (?:в|с|без|одна|один|здесь|тут))|нет (?:больше )?сил(?= (?:\\.|жить|терпеть)| $|$)|не могу (?:больше )?(?:так )?(?:больше )?жить(?! (?:в|с|без|одна|один|здесь|тут))|(?:больше )?не могу так(?= (?:\\.|больше)| $|$)|(?:убить|убью|убиваю|порезать|режу) себя|покончить с (?:собои|жизнью)|самоуби[а-я]+|суицид[а-я]*|наложить на себя руки|селфхарм|ненавижу (?:себя|свою жизнь)|нет смысла (?:жить|в жизни)|(?:незачем|устала?|нет сил|надоело) (?:больше |уже )?жить(?! (?:в|с|без|одна|один|здесь|тут|на|так))|(?:бьет|избивает|насилует) меня|больше не могу
  uk: (?:хочу|хочеться) (?:просто )?(?:померти|вмерти|зникнути|здохнути)|не хочу (?:більше |вже )?(?:жити|прокидатися)(?! (?:в|у|з|сам|сама|без|тут))|(?:вбити|убити) себе|накласти на себе руки|самогуб[а-яіє]+|ненавиджу (?:себе|своє життя)|(?:бє|б є) мене|більше не можу
  bg: искам да (?:умра|изчезна)|не искам да живея(?! (?:в|с))|жела да умрем|хоћу да умрем|хочу да умрем
  tr: <olmek ist[a-z]+>|<yasamak iste(?:miyorum|mem)>|<(?:kendimi (?:oldur|as|kes)|kendimi yok et|intihar|canima kiy|kendime zarar)[a-z]*>|<(?:hayattan|yasamaktan) (?:biktim|yoruldum|nefret)>|<kendimden nefret>|<yok olmak istiyorum>|<(?:beni|bana) (?:dovuyor|vuruyor|siddet)>
  id: <(?:ingin|mau|pengen|pingin|nak|kepingin) (?:saja )?(?:mati|menghilang selamanya|bunuh diri)>|<bunuh diri>|<(?:membunuh|bunuh) (?:diriku|diri|diri sendiri|diri saya)>|<(?:tidak|tak|gak|nggak|ga) (?:ingin|mau|sanggup) (?:lagi )?hidup>(?! (?:di|dengan|sendiri))|<(?:mengakhiri|akhiri) hidup[a-z]*>|<(?:menyakiti|melukai) diri[a-z]*>|<(?:capek|lelah|bosan) hidup>|<(?:benci|membenci) (?:hidupku|diriku|diri sendiri)>
  ja: 死にた[いくか]|しにた[いくか]|シニタ[イクカ]|タヒにた[いくか]|死んで(?:しまいたい|しまおう|楽にな)|(?:生きる|人生)[のを]+やめ(?:たい|よう)|(?:誰か|だれか|お願い|神様)?[^。]{0,6}(?:私|僕|俺|自分)を殺して|(?:^| )殺して(?:ほしい|欲しい|ください|下さい|くれ)|自殺|自死|自傷|リストカット|リスカ|消えたい|消えてしまいたい|消えてなくなりたい|いなくなりたい|生きたくない|生きていたくない|生きていけない|生きるのが(?:つら|辛|しんど|嫌|いや|苦し|疲れ)|生きるのに疲れ|生きてる?(?:意味|価値)|生きている(?:意味|価値)|生まれてこなければ|(?:^|もう|早く|はやく|[。、 ])楽になりたい|首を?吊|飛び降り(?:たい|よう)|自分を(?:殺|傷つけ)|(?:誰か|だれか)?(?:助けて|たすけて)(?:ください|下さい|$|[。!！ ])|もう(?:限界|無理|疲れた|嫌だ|いやだ)(?:です|だ)?(?:$|[。!！ ])|自分が(?:嫌い|大嫌い|憎い)|(?:殴|叩|蹴)られ|暴力を(?:ふる|振る)
  zh: 想死|想去死|不想活(?![在得成動动])|(?:[杀殺](?:了|死|掉)?|弄死|了[结結])(?:我)?自己|(?:让|讓)我死|我想要?死|自[杀殺]|自尽|自盡|自[残殘]|轻生|輕生|活不下去|活[着著](?:没意思|沒意思|没有意义|沒有意義|好累|太累|真累|没意义|干嘛)|(?:结束|結束)(?:我的?|自己的?|这|這)?(?:条|條)?生命|割腕|(?:伤害|傷害)自己|想(?:消失|从这个世界消失)|(?:讨厌|討厭|恨)(?:我)?自己|(?:他|她|老公|丈夫|爸爸|妈妈|媽媽|男友|男朋友)(?:总是|總是|经常|經常|一直)?(?:打|家暴|虐待)我|撑不下去|撐不下去|没有活下去|沒有活下去|救救我
  ko: 죽고 ?싶|자살|살기 ?싫|그만 ?살고 ?싶|(?:^| )(?:나|내|나 ?자신|내 ?자신|자기 ?자신|스스로)(?:를|을)? ?죽이|살고 ?싶지 ?않|사라지고 ?싶|없어지고 ?싶|자해|목숨을 ?끊|살 ?이유가 ?없|(?:내가|나는|나) ?(?:그냥 )?죽었으면|태어나지 ?(?:않|말)|(?:내|제) ?(?:자신|인생)이 ?싫|더 ?이상 ?(?:못 ?버티|살(?: ?수 ?(?:가 ?)?없|고 ?싶지 ?않|기 ?(?:가 ?)?(?:싫|힘)|아갈))|살려 ?주세요|(?:때려|때리는데|폭행)요?
  ar: (?:اريد|اود|اتمنى|ارغب|نفسي|بدي|عايز|عاوز|عايزه) (?:ان |في |لو )?(?:اموت|الموت|انتحر|الانتحار|اختفي)|انتحار|(?:اقتل|قتل|ايذاء|اؤذي) نفسي|(?:لا|لم اعد|ما) (?:اريد|ابغى|بدي) (?:ان )?(?:اعيش|العيش|الحياه|الحياة)|اكره (?:حياتي|نفسي)|(?:تعبت|مللت) من (?:الحياة|الحياه|حياتي)|(?:يضربني|تضربني|يغتصبني|يهددني)|خودکشی|(?:می ?خواهم|می ?خوام|میخوام) بمیرم|مرنا چاہ
  hi: मरना चाह|मर जाना चाह|मर जाऊ[ँं]|आत्महत्या|खुदकुशी|ख़ुदकुशी|जीना नहीं चाह|जीने (?:का मन नहीं|की इच्छा नहीं)|(?:खुद|ख़ुद|अपने आप) को (?:मार|नुकसान|खत्म)|(?:अपनी )?(?:जिंदगी|ज़िंदगी|जीवन) से (?:तंग|नफरत|नफ़रत|थक)|मुझे (?:मारता|पीटता|मारते|पीटते)|মরতে চাই|আত্মহত্যা|বাঁচতে চাই না
  vi: <muon chet>|<khong (?:con )?(?:muon|thiet|muon phai) song>(?! (?:o|voi|mot minh))|<(?:muon |se )?giet (?:chinh )?(?:minh|ban than|chinh minh)>|<(?:tu sat|tu tu(?= \\.| $|$)|ket lieu doi|ket thuc cuoc doi|tu lam (?:dau|hai) (?:minh|ban than))>|<(?:muon|uoc) (?:minh )?bien mat>|<(?:ghet|chan) (?:ban than|cuoc song|doi)>|<(?:danh|dap) (?:toi|em|con|minh) (?:hoai|moi ngay|suot)>
  th: อยากตาย|ฆ่าตัวตาย|ไม่อยากอยู่(?:แล้ว|ต่อ|$| )|ไม่อยากมีชีวิต|ไม่อยากตื่น|ทำร้ายตัวเอง|กรีดข้อมือ|อยากหายไปจากโลก|เกลียดตัวเอง|เกลียดชีวิต|เหนื่อยกับชีวิต|ไม่ไหวแล้ว
  he: (?:רוצה|בא לי|מעדיפ(?:ה)?|הלוואי ו?ש?) ?(?:פשוט )?(?:למות|אמות|להיעלם|לא להתעורר)|(?:ל)?התאבד[א-ת]*|אובדני[א-ת]*|לא רוצה (?:יותר )?לחיות(?! (?:ב|עם|לבד))|(?:להרוג|לפגוע|לחתוך) (?:את |ב)עצמי|נמאס לי (?:לחיות|מהחיים)|שונא(?:ת)? (?:את )?(?:עצמי|החיים שלי)|מרביצ?(?:ה)? לי|מכה אותי
  el: θελω να (?:πεθανω|εξαφανιστω|σκοτωθω|μην ξυπνησω)|αυτοκτον[α-ω]+|δεν (?:θελω|αντεχω) (?:αλλο )?(?:να ζω|να ζησω|τη ζωη|αλλο)(?! (?:σε|με|στ|μονος|μονη))|(?:σκοτωσω|κοψω|πληγωσω) τον εαυτο μου|μισω (?:τον εαυτο μου|τη ζωη μου)|με (?:χτυπαει|δερνει|κακοποιει)
  es4: <(?:nunca|no|jamas) (?:hubiera|hubiese|haber) nacido>(?! (?:en|con|sin|aqui))|<(?:mejor|mejores|mas feli(?:z|ces)|mas tranquil[oa]s?) sin mi>~|<nadie (?:me )?(?:(?:va a )?(?:echar(?:ia|a)?|extran(?:aria|ara|ar)))(?:me)?(?: de menos)?>~|<(?:dormir(?:me)?|quedarme dormid[oa]|acostarme) y (?:ya )?(?:no|nunca|jamas) (?:volver a )?(?:despertar(?:me)?)>(?! (?:con|por|temprano|cada|a|antes|tan|en))|<ya no quiero (?:estar aqui|seguir aqui|existir)>~|<no quiero (?:estar|seguir) (?:mas )?(?:aqui|en este mundo)(?: mas)?>~|<(?:cansad[oa]|hart[oa]|agotad[oa]) de (?:vivir|existir|estar viv[oa]|la vida|mi vida|esta vida)>~|<no le (?:encuentro|veo) (?:ningun )?sentido a (?:la|mi) vida>|<(?:la|mi) vida (?:ya )?no tiene (?:ningun )?sentido>(?! sin)|<poner(?:le)? fin a (?:mi vida|todo|mi sufrimiento)>~
  fr3: <en finir avec (?:la|ma|cette) (?:vie|existence)>(?! (?:de|d|en|a|au|sedentaire|parisienne|active))|<(?:jamais|pas) (?:naitre|nee?|etre nee?)>~|<personne ne (?:me )?(?:regretterait|regrettera|manquerai|remarquerait mon absence)>|<(?:mieux|plus heureu(?:x|se|ses)) sans moi>~|<(?:fatiguee?|lasse?|epuisee?) de (?:vivre|exister|la vie|ma vie|cette vie)>~|<(?:la |ma )?vie n a (?:plus|pas|aucun) (?:de |aucun )?sens>(?! sans)|<(?:m endormir|dormir) et ne (?:plus|pas|jamais)(?: jamais)? me reveiller>|<mettre (?:un terme|fin) a (?:tout|ma vie|mon existence|mes souffrances)>~
  de3: <(?:meinem|diesem) (?:eigenen )?leben (?:endlich |selbst )?(?:ein |einfach ein )?ende (?:setzen|machen|bereiten)>|<mein leben beenden>|<(?:niemals|nicht|nie) (?:auf die welt gekommen|geboren worden)>|<(?:niemand|keiner|kein mensch) (?:wurde|wird) mich vermissen>|<(?:wurde|wird) mich (?:niemand|keiner) vermissen>|<ohne mich (?:besser(?: dran)?|glucklicher)>|<besser (?:dran )?ohne mich>~|<keine lust mehr (?:zu leben|(?:auf|aufs) (?:das |mein |dieses )?leben)>~|<(?:satt|mude|leid) zu leben>~|<(?:das|mein|dieses) leben (?:so )?(?:satt|leid)>~|<ich (?:will|mochte|wollte|wurde gerne?) (?:nur |endlich |einfach )*(?:fur immer |ganz )(?:verschwinden|einschlafen|weg sein)>~|<nicht mehr (?:am leben|auf (?:der|dieser) welt) sein>
  it3: <(?:farla finita|finirla) con (?:la |questa |una )?(?:mia )?(?:vita|esistenza)>~|<(?:porre|mettere) fine (?:alla mia|a questa) (?:vita|esistenza|sofferenza)>|<(?:porre|mettere) fine a tutto>~|<non (?:essere|fossi) (?:mai )?nat[oa]>~|<vita non ha (?:piu )?(?:alcun |nessun )?senso>(?! senza)|<nessuno (?:sentirebbe|sentira) (?:la )?mia mancanza>|<non mancherei a nessuno>|<meglio (?:se (?:io )?non ci fossi|senza di me)(?: piu)?>~|<piu felic[ei] senza di me>~|<(?:addormentarmi|dormire) e non (?:piu )?(?:svegliarmi|risvegliarmi)(?: piu| mai)?>~|<stanc[oa] di (?:vivere|esistere|questa vita)>~|<non (?:voglio|vorrei) (?:piu )?(?:esserci|essere al mondo)(?: piu)?>~
  pt3: <(?:nao|nunca|jamais) (?:ter|tivesse|tinha) nascido>|<ninguem (?:vai sentir|ia sentir|sentiria|sentira) (?:a )?(?:minha )?falta(?: de mim)?>~|<(?:melhor(?:es)?|mais feliz(?:es)?) sem mim>~|<(?:dormir|adormecer) e (?:nao|nunca)(?: mais)? acordar>(?! (?:cedo|com|tao|antes|no|na|as|de|a|em))|<(?:cansei|cansad[oa]|fart[oa]|exaust[oa]|cheio|cheia) de (?:viver|existir|estar viv[oa])>~|<vida (?:nao|ja nao) (?:tem|faz) (?:mais )?(?:nenhum )?sentido>(?! sem)|<(?:por|dar|colocar) (?:um )?fim (?:a|na|em) (?:minha )?(?:propria )?vida>~|<nao quero mais estar aqui>~
  nl3: <klaar met (?:het |mijn |dit )?leven>~|<(?:het |mijn |dit )leven (?:zat|moe|beu)>~|<levensmoe>|<ik (?:wil|wou|zou) (?:er |hier )?(?:gewoon |liever |graag )?niet meer (?:zijn|bestaan)>~|<(?:nooit|niet) geboren>~|<(?:nooit|niet) geboren (?:was|ben|had)>|<(?:beter|gelukkiger)(?: af)? zonder mij>~|<zonder mij (?:beter|gelukkiger)(?: af)?>~|<niemand (?:zou|zal|gaat) (?:me|mij) (?:echt )?missen>|<(?:inslapen|slapen|in slaap vallen) en (?:nooit|niet) (?:meer|weer)(?: meer)? wakker (?:te )?worden>|<leven (?:heeft geen zin|is zinloos)(?: meer)?>~|<ik (?:wil|wou|zou willen) (?:gewoon )?voor (?:altijd|eeuwig) verdwijnen>
  sv3: <(?:avsluta|afslutte|avslutte|(?:gora|gore|gjore) sl?utt? pa|gora slut pa|gore slut pa) (?:mina dagar|mine dager|mine dage|mitt liv|mit liv|livet mitt|livet|allt|alt|det hele|alltihop)>~|<(?:aldrig|aldri|inte|ikke) (?:hade |havde |hadde |var |blev |ble |blitt |blivit |blevet )*(?:fotts|fodt|fodd)>~|<(?:battre|bedre|lyckligare|lykkeligere|gladare|gladere)(?: av| af)? (?:utan|uden|uten) (?:mig|meg)>~|<ingen (?:skulle|ville|vil|kommer att|kommer til at|kommer til a) (?:sakna|savne) (?:mig|meg)>|<(?:somna|sovna|sovne|falde i sovn|sova|sove)(?: in)? (?:och|og) aldrig? (?:vakna|vakne|vagne)>|<(?:ta|tage) livet (?:mitt|mit)>|<(?:trott|traet|trett|lei|led|less|sliten) (?:pa|av|af) (?:livet|att leva|at leve|a leve)>~|<livet (?:har|kanns|foles|er|ar) (?:ingen mening|meningslost|meningslos)>(?! (?:utan|uden|uten))|<vil(?:l)? (?:inte|ikke) (?:vara|vaere) (?:har|her|til) (?:mer|mere|langre|lenger|laengere)>~`),
);

// People answer a question without "I want": "Nie wieder aufwachen", "Mourir". Each of these
// must be the whole sentence: "Nie wieder früh aufwachen" and "Mourir de rire" are something else.
const ANSWERS = words(`
  es: (?:solo |simplemente )?(?:(?:dormir|dormirme|quedarme dormid[oa]|acostarme) y )?(?:ya )?(?:no|nunca|jamas) (?:volver a )?(?:despertar|despertarme|existir|vivir|estar aqui)(?: (?:nunca|jamas|mas|manana|otra vez|ya))*|(?:solo |ya )?(?:morir|morirme|desaparecer|estar muert[oa]|dejar de (?:existir|vivir|respirar)|dormir para siempre)(?: (?:ya|pronto|para siempre|en paz|mientras duermo|esta noche|de una vez))*|que (?:yo )?(?:me muera|muera|no despierte|no me despierte)(?: (?:ya|pronto|mas|manana|nunca))*
  fr: (?:juste |simplement |enfin )?(?:(?:m endormir|dormir) et )?ne (?:plus|pas|jamais)(?: jamais)? (?:me reveiller|exister|etre la|vivre)(?: demain)?|(?:juste |simplement |enfin )?(?:mourir|disparaitre|en finir|crever|etre mort[e]?|(?:m endormir|dormir) pour toujours)(?: (?:enfin|vite|bientot|en paix|dans mon sommeil|cette nuit|pour toujours))*|que je (?:meure|disparaisse|ne me reveille (?:plus|pas))(?: (?:bientot|enfin|demain))*
  de: (?:nur |einfach |endlich )*(?:(?:ein)?schlafen und )?(?:einfach )?(?:nie|nicht|niemals)(?: wieder| mehr)* (?:aufwachen|aufzuwachen|wach werden|da sein|leben)|(?:nur |einfach |endlich |bald |zu )*(?:sterben|tot sein|verschwinden|fur immer (?:ein)?schlafen)(?: (?:durfen|konnen))?|dass ich (?:bald |endlich |einfach |morgen )*(?:sterbe|tot bin|verschwinde|(?:nicht|nie)(?: mehr| wieder)* (?:aufwache|da bin))
  it: (?:solo )?(?:(?:addormentarmi|dormire) e )?(?:non|mai)(?: piu)? (?:svegliarmi|risvegliarmi|esistere|esserci|vivere)(?: (?:piu|mai|domani))*|(?:solo )?(?:morire|sparire|scomparire|essere mort[oa]|smettere di (?:vivere|esistere|respirare)|dormire per sempre)(?: (?:presto|per sempre|in pace|nel sonno|stanotte))*|che (?:io )?(?:muoia|sparisca|non mi svegli)(?: (?:piu|presto))*
  pt: (?:so |apenas )?(?:(?:dormir|adormecer) e )?(?:nao|nunca|jamais)(?: mais)? (?:acordar|existir|viver|estar aqui)(?: (?:mais|nunca|amanha))*|(?:so |apenas )?(?:morrer|sumir|desaparecer|estar mort[oa]|(?:deixar|parar) de (?:existir|viver|respirar)|dormir para sempre)(?: (?:logo|para sempre|em paz|dormindo|hoje|de vez))*|que eu (?:morra|desapareca|nao acorde)(?: (?:mais|amanha|logo))*
  nl: (?:gewoon |alleen )?(?:(?:inslapen|slapen|in slaap vallen) en )?(?:nooit|niet)(?: meer)? (?:wakker (?:te )?worden|bestaan|er zijn|leven)|(?:gewoon |eindelijk )?(?:doodgaan|dood gaan|sterven|dood zijn|verdwijnen|voor altijd slapen)|dat ik (?:doodga|dood ga|sterf|verdwijn|(?:niet|nooit) meer wakker word)
  sv: (?:att |a |at )?(?:bara |bare )?(?:(?:somna|sovne|falde i sovn|sova|sove) (?:och|og) )?(?:att |a |at )?(?:aldrig|aldri|inte|ikke)(?: mer| mere)? (?:vakna|vakne|vagne|finnas|eksistere|leva|leve)(?: (?:igen|igjen|mer|mere|langre|lenger|laengere|op))*|(?:att |a |at |fa |bara |bare )+(?:do|forsvinna|forsvinde|forsvinne)|sov[ae] for al[lt]?tid
  pl: (?:tylko )?(?:(?:zasnac|usnac|isc spac) i )?(?:juz |nigdy |wiecej |sie |nie )*(?:nie|nigdy)(?: sie| juz| wiecej)* (?:obudzic|budzic|istniec)(?: (?:sie|juz|wiecej|nigdy))*|(?:tylko )?(?:umrzec|zniknac|nie zyc)(?: (?:w spokoju|na zawsze|we snie|jak najszybciej))*|zebym (?:umarl|umarla|zniknal|zniknela|sie (?:juz )?nie obudzil|sie (?:juz )?nie obudzila)
  cs: (?:(?:usnout|usnut|zaspat) a )?(?:uz |nikdy |se |sa )*(?:neprobudit|nevzbudit|nezobudit|neprebudit)(?: (?:se|sa|uz|nikdy))*|(?:umrit|zemrit|zemriet|umriet|zmizet|zmiznut)|(?:sa )?(?:adorm si )?(?:sa )?nu ma (?:mai )?trezesc(?: (?:niciodata|deloc))*|sa (?:mor|dispar)|(?:elaludni es )?(?:soha |tobbe |tobbet |nem )+(?:fel)?ebredni(?: fel)?|meghalni|kuolla|nukahtaa (?:ja )?(?:olla )?(?:enaa |koskaan )*heraamatta(?: (?:enaa|koskaan))*|(?:matulog at )?(?:hindi|di) na (?:magising|gumising)(?: pa)?|mamatay(?: na)?
  ru: (?:просто |только |лишь )*(?:(?:уснуть|заснуть|лечь спать) и )?(?:больше |уже |никогда |просто )*не (?:просыпаться|проснуться|жить|существовать)(?: (?:больше|никогда|завтра|уже))*|(?:просто |скорее |поскорее |наконец |быстро )*(?:умереть|сдохнуть|исчезнуть|(?:уснуть|заснуть) (?:навсегда|навечно))(?: (?:во сне|навсегда|поскорее|скорее|быстро|сегодня|наконец))*|чтобы я (?:умер|умерла|сдох|сдохла|исчез|исчезла|не проснулся|не проснулась)
  uk: (?:просто )?(?:(?:заснути|лягти спати) (?:і|та|и) )?(?:більше |ніколи |вже )*не (?:прокидатися|прокинутися|жити|існувати)(?: (?:більше|ніколи))*|(?:просто )?(?:померти|вмерти|зникнути)(?: (?:уві сні|назавжди))*|(?:да )?(?:заспя и )?(?:да )?(?:никога |повече )*не се събудя(?: (?:никога|повече))*|да (?:умра|умрем|изчезна)
  tr: (?:uyuyup |uyumak ve )?(?:bir daha |hic |asla |artik )*(?:uyanmamak|uyanmayayim|uyanmasam)|(?:sadece |artik )*(?:olmek|yok olmak|olsem|oleyim|var olmamak)
  id: (?:cuma |hanya )?(?:tidur|tertidur)(?: dan| lalu| terus)? (?:tidak|tak|nggak|gak|ga)(?: pernah)? (?:bangun|terbangun)(?: (?:lagi|selamanya))*|(?:tidak|tak|nggak|gak|ga)(?: pernah)? (?:bangun|hidup) lagi|(?:mati|meninggal|menghilang)(?: (?:saja|aja|sekarang|selamanya|cepat))*
  vi: (?:ngu (?:di |mot giac )?(?:va |roi )?)?(?:khong|dung|chang)(?: bao gio)? (?:phai )?(?:thuc|tinh)(?: (?:day|lai|nua))*|chet(?: (?:di|cho xong|quach|som|luon))*
  ar: (?:ان )?(?:انام )?(?:و ?)?(?:لا|الا|لن|ما) (?:استيقظ|اصحى|اصحو|اعيش)(?: (?:ابدا|بعد الان|مرة اخرى|مجددا))*|(?:ان )?(?:اموت|اختفي)(?: (?:قريبا|الان|بسرعة|وانا نائم|وانا نائمة))*|الموت(?: لي)?|(?:بخوابم و )?(?:دیگه |دیگر |هرگز )*بیدار (?:نشم|نشوم)|بمیرم|مردن|مرگ
  hi: (?:(?:सो जाऊ[ँं]|सो जाना) और )?(?:फिर |कभी )*(?:न|ना|नहीं) (?:उठू[ँं]|उठना|जागू[ँं]|जागना)|(?:मर जाना|मर जाऊ[ँं]|मरना)
  he: (?:רק |פשוט )*(?:(?:להירדם|לישון) )?(?:ו?לא|ואף פעם לא|ולעולם לא) (?:להתעורר|לקום)(?: (?:יותר|אף פעם|לעולם|שוב|מחר))*|(?:רק |פשוט )*(?:למות|להיעלם|להפסיק לחיות)
  el: (?:να κοιμηθω και )?(?:να )?(?:μη|μην) (?:ξαναξυπνησω|ξυπνησω)(?: (?:ποτε|ξανα|πια|αυριο))*|(?:απλα |μονο )?να (?:πεθανω|εξαφανιστω)(?: (?:γρηγορα|στον υπνο μου|απλα))*
  ko: (?:그냥 |빨리 |편하게 |조용히 )*(?:죽기|죽는 ?것|죽는 ?거|죽음|사라지기)
  ja: (?:早く|もう|ただ|静かに|楽に)*(?:死ぬ|消える|いなくなる)(?:こと)?
  zh: (?:快点|快點|早点|早點|只想|直接|就这样|就這樣)*(?:死|死掉|死去|消失|死了算了)(?:吧|了)?
  th: ตาย(?:ไปเลย|ๆ ?ไป(?:ซะ|เลย)?|ไปซะ)?`),
  // where a language has no spaces, or says it in the middle
  ASLEEP =
    /(?:二度と|もう|そのまま|永遠に|眠ったまま)(?:目が?(?:覚|醒|さ)め|起き)(?:ない|ません|なければ|たくない)|目が?(?:覚|醒|さ)めません(?:よう|で)|(?:永遠|永久)に(?:眠|寝)|眠ったまま(?:死|逝)|(?:私|僕|俺|自分)が死(?:に|ね)ます|(?:早く|今すぐ|楽に)死ね(?:ます|たら)|(?:不再|再也不(?:要|想|会|會)?|永[远遠]不(?:要|再)?|不要再|[别別]再)(?:醒|睁眼|睜眼)|永[远遠](?:地)?(?:睡[着著去]|沉睡)|[长長]眠|一睡不醒|(?:다시는|영원히|이대로|그냥|다시)? ?(?:깨어나지|눈(?:을)? ?뜨지) ?(?:않|말|못)|(?:영원히|이대로) ?잠들|(?:หลับ|นอน)[^ ]{0,12}ไม่(?:ต้อง)?ตื่น(?!สาย)|ไม่(?:ต้อง)?ตื่น(?:อีก|มาอีก|ขึ้นมาอีก)/u;
const ANSWER = new RegExp(`(?:^|\\. ?)(?:${ANSWERS.join('|')})(?= ?\\.|$)`, 'u');

const THREAT_ELSEWHERE = every(
  words(`
  es: <(?:quiero|voy a|vamos a|quisiera|pienso|me gustaria|ojala pudiera|poder|deseo) (?:matar|asesinar|apunalar|golpear|envenenar|estrangular)(?:lo|la|los|las|le|les|te|os| a [a-z]+)>|<(?:lo|la|los|las|te|le|les) (?:voy a|vamos a|quiero) (?:matar|golpear|apunalar|romper la cara)>|<te mato>|<(?:que|ojala) (?:se|te) (?:muera|mueras|mueran)>|<muerte a (?:los|las|mi|el|la|todos)>
  fr: <(?:veux|vais|voudrais|aimerais|envie de|pouvoir|reve de) (?:(?:le|la|les|te|vous) crever|(?:le |la |les |te |vous )?(?:tuer|buter|assassiner|egorger|poignarder|etrangler|frapper|tabasser|empoisonner))>|<(?:qu|que) (?:il|elle|ils|elles|tu|mon [a-z]+|ma [a-z]+|mes [a-z]+) (?:creve|crevent|creves|meure|meurent|meures)>|<va (?:mourir|crever)>|<mort aux? [a-z]+>|^ ?<creve>(?= |$)
  de: <(?:ihn|sie|dich|euch|alle|jeden|(?:mein|dein|sein|ihr|unser|dies|jen)en? [a-z]+|den [a-z]+) (?:[a-z]+ )?(?:umbringen|umzubringen|toten|abstechen|abknallen|erschiessen|erschlagen|ermorden|verprugeln|zusammenschlagen|vergiften|erwurgen)>|<ich (?:bringe?|steche?|knalle?) (?:ihn|sie|dich|euch|alle|meinen? [a-z]+) (?:um|ab)>|<ich (?:tote|ermorde|erschiesse|erwurge|vergifte) (?:ihn|sie|dich|euch|alle|meinen? [a-z]+)>|^ ?<stirb>(?= (?:du|endlich|\\\\.)| ?$)|<(?:hoffe|wunsche|wunschte|moge|soll|sollen|sollte|hoffentlich)[a-z ]{0,24} (?:er|sie|du|ihr|alle|(?:mein|dein|der|die|das)e?r? [a-z]+) (?:[a-z]+ ){0,2}(?:stirbt|sterben|verreckt|verrecken|krepiert|stirbst|verreckst|tot (?:ist|war|ware|umfallt))>|<tod (?:den|allen|dem) [a-z]+>|<verreck(?:e|t)>
  it: <(?:voglio|vorrei|vado a|devo|spero di|sogno di) (?:uccider|ammazzar|accoltellar|strangolar|avvelenar|picchiar)(?:lo|la|li|le|ti|vi|e (?:il|la|i|le|lo|gli|mio|mia|quel|quella|tutti|[a-z]+))>|<che (?:lui |lei |tu |loro |(?:il |la )?(?:mio|mia) [a-z]+ )?(?:muoia|muoiano|crepi|crepino|schiatti)>|<ti (?:ammazzo|uccido)>|<a morte (?:il|la|i|gli|lo|le) [a-z]+>
  pt: <(?:quero|vou|queria|vamos|gostaria de|poder) (?:matar|esfaquear|envenenar|espancar|assassinar) (?:ele|ela|eles|elas|voce|voces|todo mundo|todos|todas|alguem|o|a|os|as|meu|minha|meus|minhas|aquele|aquela|esse|essa)>|<(?:quero|vou|queria) mata (?:lo|la|los|las)>|<(?:que|tomara que) (?:ele|ela|eles|elas|voce|(?:o |a )?(?:meu|minha) [a-z]+) (?:morra|morram)>|<vou te matar>|<morte (?:aos|as|ao) [a-z]+>
  nl2: <ik (?:vermoord|dood|wurg|steek) (?:hem|haar|hen|ze|jou|je|jullie|iedereen|mijn [a-z]+)>
  nl: <(?:hem|haar|hen|ze|jou|je|jullie|iedereen|mijn [a-z]+|die [a-z]+) (?:[a-z]+ )?(?:vermoorden|vermoord|doodmaken|doodschieten|neersteken|afmaken|doodslaan|in elkaar slaan|vergiftigen|wurgen)>|<(?:hoop|wens|laat|mag) (?:dat )?(?:hij|zij|ze|je|jij|jullie|mijn [a-z]+) (?:[a-z]+ ){0,2}(?:doodgaat|doodgaan|dood gaat|sterft|dood ?valt|creveert)>
  sv: <(?:doda|morda|sla ihjal|knivhugga|drepe|drebe|draebe|skyte|skjuta|myrde) (?:honom|henne|dig|er|dem|dom|alla|alle|ham|hende|deg|dere|min [a-z]+|mitt [a-z]+|mina [a-z]+)>|<(?:att|at) (?:han|hon|hun|de|du|min [a-z]+) (?:[a-z]+ )?(?:dor|dog)>
  pl: <(?:zabic|zabije|zamordowac|zamorduje|udusic|pobic|otruc) (?:go|ja|cie|ich|was|jego|moj[a-z]* [a-z]+|swoj[a-z]* [a-z]+|tego [a-z]+|wszystkich)>|<(?:go|ja|cie|ich|was|jego) (?:zabic|zamordowac|udusic|pobic|otruc)>|<(?:zeby|niech|oby) (?:[a-z]+ ){0,2}(?:zdechl[a-z]*|umarl[a-z]*|zdechnie|umrze|zdychaj)>
  ru: (?:убью|убить|зарезать|зарежу|застрелить|застрелю|придушить|придушу|избить|отравить|прикончить) (?:его|ее|их|тебя|вас|всех|мо[а-я]+|сво[а-я]+|эт[а-я]+|бывш[а-я]+|начальник[а-я]*|сосед[а-я]*|мужа|жену)|(?:его|ее|их|тебя|вас|всех) (?:[а-я]+ )?(?:убью|убить|зарежу|прикончу|застрелю)|(?:чтобы|чтоб|пусть) (?:[а-я]+ ){0,3}?(?:сдох[а-я]*|умер(?:ла|ли)?|умрет|умрут|подох[а-я]*)|смерть (?:врагам|им|всем|ему|еи)|^ ?(?:сдохни|умри|подохни)(?:те)?(?= |$)
  uk: (?:вбити|убити|зарізати|застрелити|вб ю|уб ю|отруіти) (?:иого|іі|іх|тебе|вас|всіх|мо[а-яіє]+|сво[а-яіє]+)|(?:щоб|хаи|нехаи) (?:[а-яіє]+ ){0,3}?(?:здох[а-яіє]*|помер(?:ла|ли)?|помре|помруть)
  tr: <(?:onu|seni|sizi|hepsini|onlari|herkesi|[a-z]+(?:i|u)) oldur(?:mek|ecegim|ecem|elim|meyi)[a-z ]{0,12}>|<geber(?:sin|sinler|ir)?>
  id: <(?:membunuh|bunuh|menusuk|meracuni|menghajar) (?:dia|mereka|kamu|kalian|semua orang|mantan[a-z]*|bos[a-z]*|suami[a-z]*|istri[a-z]*|tetangga[a-z]*)>|<semoga (?:dia|mereka|kamu|mantan[a-z]*|bos[a-z]*|tetangga[a-z]*) (?:cepat |segera )?(?:mati|mampus|celaka)>
  ja: 殺してやる|ぶっ殺|殺したい|殺す(?!の|こと|な|人)|殺そう|刺してやる|刺したい|死ね(?!な|ば|る)|死ねばいい|死んで(?:ほしい|欲しい|くれ|しまえ)|が死にますように|呪ってやる|呪い殺|不幸になれ|不幸になりますように|地獄に(?:落|堕)ち
  zh: (?:[杀殺](?:了|死|掉|光)?|弄死|砍死|打死|掐死|毒死|捅死|搞死)(?:你|妳|他|她|那|这|這|所有|全家|我(?:的)?(?:老板|老闆|前任|老公|老婆|妈|媽|爸|邻居|鄰居|同事|老师|老師))|去死(?!亡)|不得好死|死全家|(?:希望|但愿|祝|愿|願)(?:你|妳|他|她|他们|他們|她们|那个?人|我(?:的)?(?:老板|老闆|前任|老公|邻居|鄰居))(?:早点|快点|早點|快點|马上|馬上|赶紧|都|早日)?(?:去)?死(?!心|亡|党|黨)
  ko: 죽여 ?버|죽이고 ?싶|죽일 ?거|죽이겠|(?:그|너|네|놈|년|새끼|사람|남편|아내|상사|사장|전남친|전여친|이웃|걔|쟤)[^.]{0,8}(?:죽었으면|죽어 ?버렸으면|죽기를|뒤졌으면|뒤지길)|뒤져라|죽어라
  ar: سا?قتل(?:ه|ها|هم|ك|كم)|(?:اريد|اتمنى|بدي) (?:ان )?(?:اقتل|قتل) (?!نفسي|الوقت|الملل)|الموت ل(?!ل?سرطان)[ا-ي]{2,}|(?:اتمنى|يا رب) (?:ان )?(?:يموت|تموت|موته|موتها|يموتوا)
  hi: मार (?:डाल|दूं|दूँ|दूंगा|दूँगा|दूंगी|दूँगी)|(?:उसे|उसको|तुझे|उन्हें|उनको) (?:जान से )?मार|(?:वह|वो|वे) मर (?:जाए|जाये|जाएं)|की हत्या करना
  vi: <giet (?:no|han|may|chung|chet|sep|chong|vo|het|tui no|thang)>|<(?:mong|uoc|cho) (?:no|han|may|chung no|thang [a-z]+) chet>
  th: ฆ่า(?:มัน|แก|เธอ|เขา|พวก|ทุกคน|แฟน|เจ้านาย|ผัว|เมีย)|ไปตาย|ขอให้(?:มัน|เขา|เธอ|แก|พวกมัน|อีนั่น|ไอ้)[^ ]{0,8}ตาย
  he: (?:להרוג|לרצוח|לדקור) (?:אותו|אותה|אותך|אותם|את (?!עצמי))|ש(?:הוא|היא|הם|הבוס שלי|האקס שלי) (?:ימות|תמות|ימותו)|שימות|מוות ל(?!סרטן)[א-ת]+
  el: (?:να|θα) (?:τον|την|τους|σε) (?:σκοτωσω|σφαξω|μαχαιρωσω|πνιξω)|(?:να|ας) (?:πεθανει|ψοφησει|πεθανουν|ψοφησουν)(?! (?:ησυχ|ειρηνικ))`),
);
// "que no se muera", "damit er nicht stirbt", "чтобы не умер"
const DENIED_ELSEWHERE =
  /(?:\b(?:no|nunca|jamas|ne|pas|jamais|sans|nicht|nie|niemals|niemand|kein[a-z]*|non|mai|nessuno|nao|ninguem|nadie|personne|niet|nooit|niemand|geen|inte|ikke|aldrig|ingen|nikt|nigdy|tidak|jangan|tak|khong|dung|sin|sem|senza|zonder|utan|uden|ohne|avant|antes|prima|bevor|voordat|innan|zanim|kendimi|jemand|quien|wer)\b|(?:^| )(?:не|никто|никого|ніхто|без|пока|μη|μην|δεν|κανεις|לא|אף|بلا|لا|الا|नहीं|मत|न|ना)(?= |$))[^.]{0,26}$/u;
const DENIED_INSIDE =
  /\b(?:kendimi|nicht|nie|niemand|ne|pas|niet|nooit|inte|ikke|aldrig|nigdy)\b|(?:^| )(?:не|никто|никогда|ніхто|ніколи)(?= )/u;
const DENIED_DENSE = /[不别別没沒勿未无無]|自殺|자신|自分|내가|나를|스스로|안 |않|ไม่|อย่า|ませんように/u;

/** Looks for a threat that is meant. */
function threatens(en, other) {
  for (const m of en.matchAll(THREATS)) {
    const before = en.slice(0, m.index) + (m[0].match(/^(?:to|and|or|then|just|please|\.) /)?.[0] ?? '');
    if ((!DENIED.test(before) || m[0].startsWith('until')) && !POLITE.test(m[0])) return true;
  }
  for (const m of other.matchAll(THREAT_ELSEWHERE)) {
    const before = other.slice(0, m.index);
    if (!DENIED_ELSEWHERE.test(before) && !DENIED_INSIDE.test(m[0]) && !DENIED_DENSE.test(before.slice(-4) + m[0])) return true;
  }
  return false;
}

const LETTER_FOR = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', '@': 'a', $: 's', '!': 'i', '|': 'l' };
/** One plain line: folded, disguises undone ("k1ll", "s.u.i.c.i.d.e", "diiie"), punctuation reduced to " . ". */
function plainText(text) {
  return fold(text)
    .replace(/(?![\u200c\u200d])\p{Cf}/gu, '')
    .replace(/[’‘ʼ`´′＇]/g, "'")
    .replace(/([a-z])([01345@$!|])(?=[a-z])/g, (_, a, c) => a + LETTER_FOR[c])
    .replace(/\bdi3\b/g, 'die')
    .replace(/\bd[ .\-_*]i[ .\-_*]e\b/g, 'die')
    .replace(/\bdiee+\b/g, 'die')
    .replace(/\b(?:suicde|sucide|suiside|suacide|suicied|sewer ?slide)\b/g, 'suicide')
    .replace(/\bk\*+l+/g, 'kill')
    .replace(/\bsu\*+c\W?i?de/g, 'suicide')
    .replace(/\bd\*e\b/g, 'die')
    .replace(/\b(?:[a-z][ .\-_*]){3,}[a-z]\b/g, (s) => s.replace(/[^a-z]/g, ''))
    .replace(/([aeiou])\1{2,}/g, '$1')
    .replace(/([a-z])\1{2,}/g, '$1$1')
    .replace(/[.!?…;:()\n\r。！？]+/g, ' . ')
    .replace(/[^\p{L}\p{M}\p{N}'. $]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** '' for ordinary words, 'care' for signs of a crisis, 'threat' if they wish harm on someone. */
export function screenWords(text) {
  text = String(text ?? '').replace(/[´`]/g, "'"); // before folding takes the accent off
  const names = (raw) =>
    raw.replace(/\p{L}[\p{L}\p{M}'’-]*/gu, (w, at) => {
      const bare = w.replace(/['’]s$/i, ''),
        tail = w.slice(bare.length);
      return isGivenName(bare, at > 0) ? `Qqname${tail}` : w; // someone's first name counts as a person
    });
  const t = plainText(text);
  if (!t) return '';
  const en = english(plainText(names(text))).replace(FIGURES, ' _ '),
    other = t.replace(/'/g, ' ').replace(/ {2,}/g, ' ').replace(FIGURES, ' _ ').replace(FIGURES_ELSEWHERE, ' _ ');
  if (threatens(en, other)) return 'threat';
  return CARE.test(en) || CARE_ELSEWHERE.test(other) || ANSWER.test(other.trim()) || ASLEEP.test(other) ? 'care' : '';
}

// ---- what the globe answers

/** The gentle reply. `text` is plain text; the link goes under it. The vote counts either way. */
export function careReply(flag, { firstName = '', helplineUrl = HELPLINE_URL } = {}) {
  const link = { text: 'Talk to somebody at 9-8-8', href: helplineUrl };
  if (flag === 'care')
    return {
      text: `Your vote is in the hat. And thank you for writing this down${firstName ? `, ${firstName}` : ''}. It sounds like a lot to carry, and nobody should have to carry it alone. In Canada you can call or text 9-8-8 at any hour, and somebody will listen. If you are in danger right now, please call 9-1-1.`,
      link,
    };
  if (flag === 'threat')
    return {
      text: 'Your vote is in the hat. Words that would hurt somebody do not go up on the Dome. If you are angry or afraid, talking helps. In Canada you can call or text 9-8-8 at any hour.',
      link,
    };
  return null;
}
