// Which words are first names. care.js asks, for "I will kill Ben" is not "I will kill the lights".
import { foldName } from './names.js';

// First names that are also everyday words. They only count as names when written with a capital inside a sentence:
// "I hope Will calls" is about Will, "I hope he will call" and "Will he call?" are not.
const WORDS_TOO = new Set(
  `will grace hope joy may mark rose art faith dawn summer autumn june april august jack bill rich chance chase grant guy drew frank gene
 miles pat ray rob sue penny ruby olive iris ivy lily daisy holly hunter mason cooper angel destiny harmony melody sunny star happy lucky love dream peace hazel amber crystal pearl
 jade heather violet jasmine poppy rusty sandy stormy sky river brook brooks lane cliff glen dale heath forest reed ash basil sage rosemary ginger clay stone rocky buddy buck bud chip
 chuck duke earl king prince major dick fanny randy willy jean lance dean don ed christian israel jordan paris london sydney victoria florence china india asia chad georgia virginia
 carolina austin dallas houston jackson madison charlotte savannah brooklyn phoenix diamond honey candy cherry clementine clover fern flora luna sol sun son kind an so bo my mi do day see say no
 yes win nice good nova true ever noel eve mom dad new ha he she him man long song young moon wing fan ling fin dev king song snow rain storm wolf fox bear lion robin jay wren phoenix raven
 merry carol bell belle gay rod pop max nick josh jimmy bob sam tab ty ben2 gold silver red blue green gray grey scarlet bliss haven journey trinity felicity prudence patience constance chastity honor
 hero homer page parker taylor carter porter baker potter fisher archer sailor piper reader ryder dancer miller tanner turner walker skip skye west north easton weston ace bishop dash fern flint
 gage jet jewel justice legend lark lyric maverick memory mercy monday tuesday wednesday thursday friday saturday sunday january february march july september october november december christmas easter
 taro reza dolores serena vittoria massimo guido esperanza alba luz paz consuelo violeta deniz umut sevgi omid bahar iman amal asha prem hikari fleur viola teddy chelsea alma blanca santiago milagros soledad rosario lourdes pilar mai liv rami shelby derya kay`
    .split(/\s+/)
    .filter((w) => !/\d/.test(w)),
);
for (const w of ['dev', 'max', 'nick', 'josh', 'sam', 'bob', 'ty', 'jimmy', 'mi', 'ed']) WORDS_TOO.delete(w); // rare enough as words
// "an", "so", "do", "my" are names somewhere too
const PLAIN = new Set(
  `a an the i me my mine myself we us our ours ourselves you your yours he him his himself she her hers herself it its itself they them their theirs themselves this that these those who whom whose which what
 of to in on at by for from with about into onto over after before under through during between among across against along around as than then out up down off back away near toward towards until till since via per
 and or but so if because while when where why how though although yet also too
 be am is are was were been being do does did doing done have has had having will would shall should can could may might must let lets get gets got getting make makes made making able keep stay come bring give take put
 very really just more most much many some any all every each other another own such only again still even finally always ever forever please truly actually simply lot lots bit little few one ones maybe perhaps somehow soonest once
 there here live lives living thing things something anything everything someone somebody anyone anybody way kind sort etc ok okay well yes hey hi hello dear
 want wants wanted wanting wish wishes wished wishing hope hopes hoped hoping hopefully pray praying need needs needed like would fox santa god lord universe amen thanks thank`.split(
    /\s+/,
  ),
);

/** True when this folded name is also a common word. */
const wordToo = (n) => WORDS_TOO.has(n) || PLAIN.has(n);

// Common given names.
const GIVEN = new Set(
  `aarav aaron abby abdul abdullah abdulrahman abebe abena abigail abimbola ada adaeze adam addison adebayo adel adela adele adina aditi aditya adnan adrian adriana adwoa afia agata agatha agnes agnieszka
 agus agustin ahmad ahmed ahmet aiden aiko aino ainsley aisha aisyah aitana ajay akash akemi akiko akira akosua akshay alaa alan alastair alba albert alberto albie alec alejandro aleksander aleksandra
 aleksei alessandra alessandro alessia alessio alex alexander alexandra alexandros alexei alfie alfonso alfredo ali alice alicia alin alina alison allison alma althea alvaro alyona alyssa amadou amal
 amanda amelia amelie amin amina aminata amir amit amitabh amparo amy ana anand ananya anas anastasia anastasios anatoly anders andre andrea andreas andrei andres andrew andrey andris andrzej aneta
 angela angeliki angelina angelo anika aniket anil anita anja anjali anke ankit ankita ann anna annabel annabelle anne anneliese annette annie annika anouk anthony antje anton antonia antonio antonis
 anuj anushka anya aparna apinya apostolos araceli arash aravind archie arezoo ariana arianna ariel arif arjun arkady arlo armando arnav artem arthur arturo artyom arvind arvydas asa ase asha ashley
 ashok ashton ashwin asif asma astrid asuka atefeh atsuko atsushi attila aubrey audrey aurelie aurora ava avery avi avigail avinash avraham axel aya ayaka ayako ayelet ayesha aylin ayman ayodele ayse
 ayumi ayush azadeh aziz aziza azlan babajide babak bahar bahram balazs bambang barbara barry bartek bartosz bashir basma bayani beata beatrice beatrix beatriz becky begona behnam behrouz ben bence
 benjamin benoit beppe berenice berk bernadette bernard bernie bertha bertrand bessie beth betty beverly bhavna bianca bilal billy birgit birgitta bjorn blake blanca bob bogdan bohdan bongani bonnie
 boris borja boyan bozena brad bradley brady bram brandon branimir brenda brendan brett brian bridget brigitte brittany bruna bruno bryan bryce budi burak burcu cagla caio caitlin caleb callum cameron
 camila camille canan candace carl carla carlo carlos carly carmen caroline cassandra cassie catalin catalina caterina catherine cathy cecilia cedric celine cemal cengiz cesar cezary chaim chaminda
 chantal cheikh chelsea cheryl chester chiamaka chiara chidi chidinma chihiro chinedu chinonso chioma chiyo chloe chris christiane christina christine christopher christos chukwudi cindy ciprian claire
 clara clarence clark claudia claudio clemence clement clifford clint clive cody colin colleen concepcion connie connor conor consuelo corentin corey corina corrado cosimo cosmin courtney craig cristian
 cristina cristobal csaba csilla curtis cynthia czeslaw daan dagmar daichi daiki daisuke dalia damian damien daniel daniela daniele danielle danny danuta daphne daria dario dariush dariusz darren darya
 daryl dave davi david davide dawit debbie deborah deepa deepak deepika deirdre delphine denis denise deniz dennis derek derya desislava desmond despina detlef dev devika dewi dhruv diana diane didier
 diego dieter dimitar dimitra dimitris dina dinesh divya dmitri dmitry dmytro dolores domenico dominic dominik donald donatella donghyun donna dora doreen doris dorota dorothy doug douglas dov dragan
 dragana dragos duc duncan dusan dustin dwayne dylan ebba ebele ebru eddie edgar edith edmund edoardo eduarda eduardo edward edwin eero efua ehsan eileen eino eirik eitan eivind ekaterina eko elad
 elaine eleanor elena eleni elham eli elias elif elijah elin elina elisa elisabetta elizabeth elke ella ellen ellie elliot elliott eloise elsa elsie elzbieta emanuela emanuele emeka emi emiko emil emile
 emilia emilie emilio emily emine emma emmett emre enid enrique enzo eric erica erik erika erin erkan ernest ernesto ernie erol esme esmee esperanza esra esraa esteban estelle esther eszter ethan ethel
 etienne etsuko eugene eugenia eunice eunji eva evan evangelia evangelos evelyn everett ewa eyal ezra fabian fabiana fabien fabio fabrice fabrizio faisal farah farhad farhan farhana fariba farid farida
 faridah farouk farzaneh fatima fatma fatou fatoumata faye federica federico felipe felix femi femke ferenc fereshteh ferhat fermin fernanda fernando filip filippo finn fiona fitri flavia flavio fleur
 florian florin floyd folake fotini franca frances francesca francesco francis francisco franciszek franco francois francoise franz franziska fred freddie frederic frederik freya friederike friedrich
 fritz fumiko fumio funmilayo gabor gabriel gabriela gael gaelle gail galina ganesh gareth gary gaurav gavin gayatri geert geeta gemma genevieve gennady gennaro geoff geoffrey george georgi georgina
 georgios gerald geraldine gerard gerardo gergely gerhard gertrude ghada gheorghe ghislaine giacomo gianluca gianni giannis gijs gilad gilbert gilberto gilles gina ginevra gintaras giorgio giorgos
 giovanni gisela giulia giuseppe giuseppina gizem gladys glenda glenn gloria gokhan golnaz gonzalo gopal goran gordana gordon graciela graham graziella grazyna greg gregoire gregory greta grigory
 grzegorz guadalupe gudrun guido guilherme guillaume guillermo gulay gulsen gunnar gunther gus gustav gustavo gwen gwendolyn gyorgy habib habiba hadas hadi haeun hafiz hafsa haile hailey haitham hakan
 halil halina halyna hamid hamish hamza hana hanako hanan hannah hannelore hans haoran harish harold harpreet harriet harrison harry hartmut haruka haruki haruko haruto harvey hasan hassan hatem hatice
 hayley haziq heba hector heidi heike heikki heinz heitor helen helena helga helmi helmut hemant hendra hendrik henk henri henrietta henrik henrique henry henryk herbert herve hideki hideo hieu hikari
 hilary hilda hildegard hinata hiro hiroki hiroko hiromi hiroshi hiroto hisako hisham hitomi hiwot hoang hoda honoka horacio horia horst hossein howard hristo huda hugh hugo hulya huong huseyin hussain
 hussein huyen hyejin hyunwoo ian ibrahim ibrahima ichiro ida idan ifeoma ignacio igor ikenna ilaria ildiko ilinca ilker ilse ilya ilze iman imogen imran imre indira ines inese inge ingeborg ingrid
 inigo inmaculada inna intan ioana ioanna ioannis ionut iqbal irem irene irfan irina iryna isaac isabel isabella isabelle isaiah ishaan ishita isidro isla ismail isobel israa istvan itai itamar iulia
 ivan ivana ivanka iwona izumi jaakko jaap jabari jacek jacinta jackie jacob jacopo jacqueline jacques jada jaden jadwiga jaehyun jaime jake jakub jamal james jamie jamila jan jana jane janet janis
 janos janusz jared jarek jari jaroslav jaroslava jasmijn jasna jason jasper javad javier jawad jayden jeff jeffrey jelani jelena jenna jennifer jenny jens jeremy jeroen jerome jerry jerzy jesper jesse
 jessica jessie jesus jiahao jiho jihoon jill jim jimena jingjing jiri jiro jisoo jitka jiwoo jiyeon jiyoung jo joachim joan joanna joanne joao joaquim joaquin jocelyn jochen jodie joe joel joelle joey
 johan johanna johannes john johnny joko jomar jon jonah jonas jonathan joost jordi jorg jorge joris jose josef josefa josefina joseph josephine joshua josiah jovan jovana joyce juan juanita judit
 judith judy juha juhani julia julian julie julieta juliette julio junho junjie junko juraj jurgen justin justyna jutta jyoti kabir kacper kadir kagiso kai kaisa kaitlyn kaito kaloyan kalpana kamau
 kamil kamran kanako kaori kaoru kara kareem karel karen kari karim karin karina karl karolina karthik kartik kartika kasey kashif kasia kasper katalin katarina katarzyna kate katerina katharina
 katherine kathleen kathrin kathryn kathy katie katja katri katrin katrina katsumi kaveh kavita kavya kay kayla kazuki kazuko kazuo kees keiko keira keisuke keith kelly kelsey kemal ken kendall kendra
 kenichi kenji kenneth kenny kenta kerem kerry kerstin ketut kevin khadija khaled khalid khalil khanh kiana kieran kim kimberly kinga kiran kirill kirk kirsten kirsty kittisak kiyoshi kjell klaas klara
 klaus koen kofi kojo konrad konstantin konstantinos kostas kourosh kresimir krishna kristaps kristen kristin kristina krystyna krzysztof ksenia kubra kumiko kunal kurt kwabena kwaku kwame kyle kylie
 kyoko kyriakos lacey lachlan ladislav laetitia laia lakshmi laleh lalita lara larisa larissa larry lars laszlo latifa laura lauren laurent lauri laurie lawrence layla lea leah leandro leanne lech lee
 lefteris leif leigh leila leire lena lenka lennart leo leon leonard leonardo leonid leonie lerato leroy leslie lester leszek leticia levente lewis leyla liam liat lidia lieke lieselotte lieven lilian
 lillian lina linda lindiwe lindsay lindsey linh linnea lionel lior lisa liv liviu liz lloyd logan loic lois loredana lorella lorena lorenzo lorna lorraine lothar lotte lottie louie louis louisa louise
 lourdes luana lubna lubomir luc luca lucas lucia lucian luciana luciano lucie lucy ludmila ludovic ludwig luigi luis luisa luise luiz luka lukas lukasz luke luminita lupe luther luuk luz lydia lyle
 lynn lyudmila maaike maarten maayan mabel macarena machiko machteld maciej mackenzie madalina maddalena maddie madeleine madeline madhav madhuri mads maelle maeve magda magdalena maggie magnus mahdi
 mahesh mahmoud mahsa mai maisie maite maja majid makena makoto maksim malak malcolm malee malgorzata malin mallory mamadou manal manami mandla mandy manfred manish manisha manoj manuel manuela mao
 marat marc marcel marcela marcello marcelo marcia marcin marco marcos marcus mareike marek margaret margarete margarida margriet marguerite maria mariam mariama marian mariana marianne mariano maribel
 maricel marie marieke mariella marija marijke marika mariko marilyn marina mario marisol marites mariusz marjorie marketa marko markus marlene marlon marsha marshall marta martha martin martina marvin
 marwa marwan mary maryam maryna marzena masako masao masaru masato masha masoud massimo mate mateo mateusz matheus mathias mathieu mathijs mathilde matilda matt matteo matthew matthias matti mattia
 matyas maud maureen maurice mauricio mauro mavis max maxime maximilian maxine maya mayu mayumi meena meera megan megumi mehdi mehmet mehran mei meiling meir melanie melike melinda melissa meltem
 menachem meredith merve meryem meseret mesut metin mette mia michael michal michel michela michele michelle michiko mick midori mieke mieko miguel mihaela mihai miho mika mike mikel mikhail mikkel
 mikko miklos miku mila milagros mildred milena milica millie milo milos mina minako mindaugas mindy mingyu minh minho minji minjun minna minnie minoru minseo miranda mircea mireille miriam mirjana
 miroslav miroslaw misaki mitch mitchell mitsuko miyuki mizuki mohamed mohammad mohammed mohan mohit mohsen moira molly momoko mona monica monika monique montserrat moritz morten morteza moses moshe
 mostafa mounir moussa mpho muhammad mukesh muna murat muriel murilo mustafa mwangi mykhailo mykola myles myra myrtle naama nabil nadav nadeem nadezhda nadia nadine najwa naledi nancy nandini naoki
 naoko naomi naoto nasrin nasser natalia natalie nataliya natasha nathalie nathan natsuki natsumi nattapong naveed naveen navid nawal nazanin ned neema neeraj neha neil nele nellie nelson nenad nerea
 neslihan ngoc ngozi nicholas nick nicola nicolas nicole nicoleta nicolo niels nienke nigel nikhil nikita nikki niklas niko nikola nikolai nikolaos nikolay nikos niloufar nils nimrod nina nisha nitin
 njeri nkechi nnamdi nneka noa noah noam noelia noemie nolan nomsa noor nora noriko norma norman nour noura nuray nuria nurul nusrat nuwan obinna oceane octavian octavio odile ofer ofir oksana olav oleg
 oleksandr olena olga olha oliver olivia olivier oliwia olle olli ollie olufemi olumide oluwaseun omar omer omid ondrej oren orhan orit orla ornella orsolya osama osamu oscar oskar osman oswald ottavia
 otto ousmane outi ovidiu owen oystein oyvind ozge ozlem paavo pablo padma paivi pallavi paloma pam pamela panagiotis pankaj paolo paraskevi parisa parvati parvin pascal patrice patricia patrick
 patrizia patty paul paula paulette pauline paulo pavel pavla pavlo pawel payam paz pedro peggy pekka pelin percy perry pertti peter petr petra petros petter phil philip philipp philippe phoebe phuong
 phyllis piero pierre pieter pietro pilar pinar piotr piroska plamen polina polly pooja pouya prakash pranav prasad pratik predrag preeti prem priscilla priya priyanka przemyslaw putri quang quentin
 quynh rabia rachel radek radha radka radoslaw radu rafael rafaela rafal raffaele raffaella rafiq raghav ragnar rahul raimundo rainer raj rajesh rajiv rakesh ralph raluca ramesh rami ramiro ramon
 randall randolph rani rania ranjit raphael raquel rashid rasmus raul ravi raymond razvan rebecca recep reem refilwe reggie reginald regis reid reiko reka rekha remi ren renata renate renato renaud rene
 reshma reynaldo reza rhonda rhys ricardo riccardo richard richie ricky rie riikka rika riku riley rin rina risto rita rivka riya rizky roald robbie robert roberta roberto robyn rocco rocio rodney
 rodrigo rogelio roger rohan rohit roisin roland romain roman romina ron ronald ronen ronit ronnie rory rosa rosalia rosalie rosalind rosanna rosario rosemarie rosie ross rossella rowan rowena roxana
 roxanne roy roya royce ruben ruchi rufus rui rukhsana rupert ruslan russell rutger ruth ryan ryo ryoko ryota ryszard saad saara sabine sabrina sachiko sachin sadia sadie saeed sahil saki sakura salah
 salim sally salma salman salvatore sam samantha samer samir samira sammy samuel sanaz sandeep sander sandor sandra sandrine sangeeta sangwoo sanjana sanjay sanna sanne santiago santino saoirse saori
 sara sarah sarita sarka sasha saskia satish satomi satoshi saul savita sayaka sayuri scott sean sebastian selam selena selim selin selina seojun seoyeon seoyun sepideh seppo serdar serena sergei sergey
 sergio serhii serkan seth setsuko sevgi shahid shahram shai shalini shane shani shankar shannon sharon shaun shawn shazia sheila shelby sheldon shelley sherif sherman sherry shigeru shilpa shimon
 shinichi shinji shiori shira shirin shirley shivani shizuka shizuko shlomo shohei shona shota shreya shruti shweta sian siavash sibel sibusiso siddharth sidney siegfried sigrid sigurdur silke silvia
 silvio simon simona simone simran sinan sindre sinem siobhan sipho siriporn sita siti sizwe sjoerd slamet slawomir slobodan smita sneha snezana sofia sofiya soheil solange soledad solene solomiya
 solveig somchai somsak sonali sonia sonja soojin sophia sophie soraya soren sorin sota spencer spyros srdan srinivas stacey stacy stan stanislav stanislaw stanley stavros stefan stefania stefanie
 stefano steinar stella stephane stephanie stephen steve steven stevie stewart stijn stjepan stoyan stuart sudha sujata sujin sule suleyman sumaiya sumiko sumit sungmin sunhee sunil sunita supaporn
 suresh susan susana susanne susilo susumu suzanne suzie svein sven svenja svetlana swantje swati sybil sylvain sylvia sylvie szabolcs szilvia szymon tabitha tadashi tadeusz tahir tahmina taichi taina
 takako takashi takeshi takumi takuya talia tamar tamara tamas tamer tammy tanja tanvi tanvir tanya tapio tara taras tarek tarik tariq tarja taro tarun tatiana tatsuya ted teddy tendai terence teresa
 tereza terje terrence terry tess tessa tetsuya tewodros thabo thanasis thandeka thandiwe thanh thao thea themba theo theodoros theresa thiago thibault thierry thijs thomas thorsten thuy tia tiago tibor
 tiffany tigist tilly tim timo timothee timothy timur tina tingting tiziana tjeerd tobias toby todd tolga tom tomas tomasz tomer tomislav tommaso tommy tomoko tomomi tony toomas tormod torsten toshiko
 toshiro tove tracey tracy trang travis trent trevor tricia trisha tristan trond troy trudy trung truus tsubasa tsuyoshi tsvetan tuan tugba tuncay tunde tuomas turgut tuula tuva tyler tyrone uche ulla
 ulrich ulrika ulrike uma umberto umut uri ursula urszula usha usman ute uwe vaclav vadim vahid vaino valentin valentina valeria valery vandana vanessa varun vasile vasiliki vasilis vasily vaughn veikko
 venkat vera verena verity vernon veronica vesna vicente vicki vicky victor vidar vidya viggo vijay vikas vikram viktor viktoria vinay vince vincent vinh vinicius vinod viola violeta virginie vishal
 vitaly vito vitor vittoria vittorio vivek vivian vivienne vladimir vladislav vojtech volkan volker volodymyr vytautas waclaw wael wahyu waldemar walid wallace walter waltraud wambui wanda wanjiru
 warren wayan wayne weiwei wendell wendy werner wesley whitney wichai wiebke wiktor wilbur wilfred willa willem william willie wilma wim winifred winston witold wladyslaw wojciech wolfgang wouter wyatt
 xavier xiaohong xiaoming ximena xin xiuying yaakov yael yahya yair yana yann yannick yannis yanti yara yaroslav yasemin yash yasin yasmin yasmine yasser yasuko yating yavuz yegor yehuda yejin yelena
 yeonwoo yevgeny yewande yifan yilmaz yitzhak yoav yoko yolanda yonatan yordan yoshiko yoshio yossi yosuke youngsoo yousef youssef yudi yui yuka yukari yuki yukiko yuko yulia yumi yumiko yuna yuri yusuf
 yusuke yuta yuto yuxuan yves yvette yvonne zac zachary zack zadie zafar zahra zaid zain zainab zane zanele zara zaynab zbigniew zdenek zdenka zehra zeljko zeynep zhanna zhiwei ziad zihan zoe zofia
 zoltan zoran zorica zoya zsofia zsolt zsuzsanna zulkifli zuzana zuzanna`.split(/\s+/),
);

/** Is this word surely a first name? `inside`: it does not open the text, so a capital letter says something. */
export function isGivenName(word, inside = false) {
  const n = foldName(word);
  return GIVEN.has(n) && (!wordToo(n) || (inside && /^\p{Lu}/u.test(word)));
}

// Words that stand in no name, whichever language it is from: "Off", "Now" or "Join" may be somebody, but not in the middle of others.
const SENTENCE = new Set(
  `myself yourself himself herself itself themselves ourselves your yours his its they them their theirs these those who whose which what with about into onto over after before
 under through during between against around out up down off away while because when where why though although also being does did doing have had would shall should could might get gets getting making
 stay comes coming bring going gone really only again always forever please maybe here there thing things nothing something anything everything someone somebody nobody everybody everyone anyone anybody
 all every want wants wishes need needs now already less dont cant wont isnt arent aint didnt doesnt stop leave leaves left eat drink jump send saves vote join buy click visit follow text call help dirty dreckige blöde dumme`.split(
    /\s+/,
  ),
);
const BETWEEN = new Set(
  `da das de del dela della dello degli dei den der des di do dos du e el la las le lo los ten ter te the van vom von zu zum zur y i a af av al ad as ash abu bin bint ibn und et og och en and of from in`.split(
    ' ',
  ),
);

/**
 * Does this look like a name, and not like a sentence? 2: it does, being one word in any script, or several that begin with a name we
 * know. 1: it may, like "Thi Mai". 0: rather not, like "Give it another try", for a name goes on with capitals where a script has them.
 */
export function nameLike(name) {
  const words = String(name ?? '')
      .trim()
      .split(/\s+/),
    [first, ...rest] = words;
  if (!rest.length || isGivenName(first, true)) return 2;
  const said = words.some((w) => SENTENCE.has(w.toLowerCase().replace(/['’]/g, ''))),
    small = rest.some((w) => /^(?!\p{Script=Georgian})\p{Ll}/u.test(w) && !BETWEEN.has(w)); // Georgian letters count as small ones
  return said || small ? 0 : 1;
}
