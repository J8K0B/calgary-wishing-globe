// The bright stars at their real places (J2000): name, right ascension in hours, declination in degrees, magnitude, colour index B-V.
// Names are the common ones; stars without one carry their Bayer letter and constellation.
export const STARS = `
betelgeuse 5.9195 7.407 .5 1.85|rigel 5.2423 -8.202 .13 -.03|bellatrix 5.4189 6.35 1.64 -.22|saiph 5.7959 -9.67 2.06 -.17|alnitak 5.6793 -1.943 1.77 -.21|alnilam 5.6036 -1.202 1.69 -.18|mintaka 5.5334 -.299 2.23 -.22|meissa 5.5856 9.934 3.33 -.18|hatysa 5.5906 -5.91 2.77 -.24|trapezium 5.588 -5.39 3.4 -.1|eta-ori 5.408 -2.397 3.36 -.17|tabit 4.8306 6.961 3.19 .45|pi4-ori 4.8534 5.605 3.69 -.17|pi5-ori 4.9042 2.441 3.72 -.18|pi2-ori 4.8435 8.9 4.36 .01|pi1-ori 4.9149 10.151 4.65 .08|pi6-ori 4.9758 1.714 4.47 1.4|omi2-ori 4.9396 13.514 4.07 1.15|mu-ori 6.0397 9.647 4.13 .16|xi-ori 6.1989 14.209 4.45 -.18|nu-ori 6.1262 14.768 4.42 -.17|chi1-ori 5.9064 20.276 4.39 .59|chi2-ori 6.0653 20.138 4.64 .28|tau-ori 5.2934 -6.844 3.59 -.11
aldebaran 4.5987 16.509 .85 1.54|elnath 5.4382 28.608 1.65 -.13|tianguan 5.6274 21.143 3 -.19|theta2-tau 4.4777 15.871 3.4 .18|gamma-tau 4.3299 15.628 3.65 .99|delta1-tau 4.3822 17.543 3.76 .98|ain 4.4769 19.18 3.53 1.01|lambda-tau 4.0113 12.49 3.47 -.12|xi-tau 3.4528 9.733 3.74 -.09|omi-tau 3.4135 9.029 3.6 .89
alcyone 3.7914 24.105 2.87 -.09|atlas 3.8194 24.053 3.63 -.08|electra 3.7479 24.113 3.7 -.11|maia 3.7638 24.368 3.87 -.07|merope 3.7721 23.948 4.18 -.06|taygeta 3.7535 24.467 4.3 -.11
pollux 7.7553 28.026 1.14 1|castor 7.5767 31.888 1.58 .03|alhena 6.6285 16.399 1.93 0|mebsuta 6.7322 25.131 2.98 1.4|tejat 6.3827 22.514 2.88 1.64|propus 6.2479 22.507 3.28 1.6|wasat 7.3354 21.982 3.53 .34|mekbuda 7.0685 20.57 3.79 .79|xi-gem 6.7549 12.896 3.36 .43|lambda-gem 7.3016 16.54 3.58 .11|kappa-gem 7.7408 24.398 3.57 .93|tau-gem 7.1857 30.245 4.41 1.26|theta-gem 6.8798 33.961 3.6 .1|iota-gem 7.4288 27.798 3.79 1.03|nu-gem 6.4827 20.212 4.15 -.13
sirius 6.7525 -16.716 -1.46 0|mirzam 6.3783 -17.956 1.98 -.23|wezen 7.1399 -26.393 1.83 .67|adhara 6.9771 -28.972 1.5 -.21|aludra 7.4016 -29.303 2.45 -.08|furud 6.3386 -30.063 3.02 -.19|omi2-cma 7.0504 -23.833 3.02 -.08|muliphein 7.0626 -15.633 4.11 -.12|iota-cma 6.9356 -17.054 4.37 -.07
procyon 7.655 5.225 .34 .42|gomeisa 7.4525 8.289 2.9 -.09
capella 5.2782 45.998 .08 .8|menkalinan 5.9921 44.947 1.9 .03|mahasim 5.9954 37.213 2.62 -.08|hassaleh 4.9499 33.166 2.69 1.53|almaaz 5.0328 43.823 2.99 .54|haedus 5.1086 41.234 3.17 -.18|zeta-aur 5.0413 41.076 3.75 1.22
mirfak 3.4054 49.861 1.79 .48|algol 3.1361 40.956 2.12 -.05|zeta-per 3.9022 31.884 2.85 .12|epsilon-per 3.9642 40.01 2.89 -.18|delta-per 3.7154 47.788 3.01 -.13|gamma-per 3.0799 53.506 2.93 .7|rho-per 3.0863 38.84 3.39 1.65|xi-per 3.9827 35.791 4 .01|eta-per 2.845 55.896 3.76 1.68
schedar .6751 56.537 2.23 1.17|caph .153 59.15 2.27 .34|gamma-cas .9451 60.717 2.47 -.15|ruchbah 1.4303 60.235 2.68 .13|segin 1.9066 63.67 3.38 -.15
dubhe 11.0621 61.751 1.79 1.07|merak 11.0307 56.382 2.37 -.02|phecda 11.8972 53.695 2.44 0|megrez 12.2571 57.033 3.31 .08|alioth 12.9005 55.96 1.77 -.02|mizar 13.3988 54.925 2.27 .02|alkaid 13.7923 49.313 1.86 -.19|talitha 8.9868 48.042 3.14 .19|tania 10.3721 41.499 3.05 1.59|alula 11.308 33.094 3.48 1.4
polaris 2.5303 89.264 2.02 .6|kochab 14.8451 74.156 2.08 1.47|pherkad 15.3455 71.834 3.05 .05|yildun 17.537 86.586 4.36 .02|epsilon-umi 16.766 82.037 4.23 .89|zeta-umi 15.734 77.794 4.32 .04|eta-umi 16.292 75.755 4.95 .37
regulus 10.1395 11.967 1.35 -.11|denebola 11.8177 14.572 2.14 .09|algieba 10.3329 19.842 2 1.15|zosma 11.2351 20.524 2.56 .12|chertan 11.2373 15.43 3.33 -.01|adhafera 10.2782 23.417 3.44 .31|rasalas 9.8794 26.007 3.88 1.22|epsilon-leo 9.7642 23.774 2.98 .8|eta-leo 10.1222 16.763 3.49 -.03
spica 13.4199 -11.161 .97 -.23|porrima 12.6943 -1.449 2.74 .36|vindemiatrix 13.0363 10.959 2.83 .94|arcturus 14.261 19.182 -.05 1.23|izar 14.7498 27.074 2.37 .97|muphrid 13.9114 18.398 2.68 .58|seginus 14.5346 38.308 3.03 .19|nekkar 15.0324 40.391 3.5 .97|delta-boo 15.2584 33.315 3.46 .95|alphecca 15.5781 26.715 2.23 -.02
gienah 12.2634 -17.542 2.59 -.11|kraz 12.5731 -23.397 2.65 .89|algorab 12.4977 -16.515 2.95 -.05|minkar 12.1687 -22.62 3 1.33|alphard 9.4598 -8.659 1.98 1.44|cor-caroli 12.9338 38.318 2.89 -.12
vega 18.6156 38.784 .03 0|deneb 20.6905 45.28 1.25 .09|altair 19.8464 8.868 .77 .22|sadr 20.3705 40.257 2.2 .68|aljanah 20.7702 33.97 2.46 1.03|fawaris 19.7496 45.131 2.87 -.03|albireo 19.512 27.96 3.08 1.13|sheliak 18.8347 33.363 3.45 0|sulafat 18.9824 32.69 3.24 -.05|tarazed 19.771 10.613 2.72 1.52|alshain 19.9219 6.407 3.71 .86|okab 19.0902 13.863 2.99 .01|theta-aql 20.1884 -.821 3.24 -.07|delta-aql 19.425 3.115 3.36 .32|lambda-aql 19.1041 -4.883 3.43 -.09
antares 16.4901 -26.432 .96 1.83|dschubba 16.0056 -22.622 2.32 -.12|acrab 16.0906 -19.805 2.62 -.07|pi-sco 15.9809 -26.114 2.89 -.19|sigma-sco 16.3531 -25.593 2.89 .13|tau-sco 16.5981 -28.216 2.82 -.25|epsilon-sco 16.8361 -34.293 2.29 1.15|mu1-sco 16.8645 -38.047 3.04 -.2|zeta2-sco 16.9097 -42.361 3.62 1.37|eta-sco 17.2026 -43.239 3.33 .41|sargas 17.622 -42.998 1.87 .4|kappa-sco 17.7081 -39.03 2.41 -.22|shaula 17.5601 -37.104 1.63 -.22|lesath 17.5127 -37.296 2.69 -.22
kaus-australis 18.4029 -34.385 1.85 -.03|nunki 18.9211 -26.297 2.05 -.13|ascella 19.0435 -29.88 2.59 .08|kaus-media 18.3499 -29.828 2.7 1.38|kaus-borealis 18.4662 -25.422 2.81 1.04|alnasl 18.0968 -30.424 2.98 1|phi-sgr 18.7609 -26.991 3.17 -.11|tau-sgr 19.1157 -27.67 3.32 1.19
markab 23.0793 15.205 2.48 -.04|scheat 23.0629 28.083 2.42 1.67|algenib .2206 15.184 2.83 -.23|alpheratz .1398 29.09 2.06 -.11|mirach 1.1622 35.621 2.05 1.58|almach 2.065 42.33 2.17 1.37|enif 21.7364 9.875 2.39 1.53|homam 22.691 10.831 3.4 -.09|matar 22.7167 30.221 2.94 .86|biham 22.17 6.198 3.53 .08|delta-and .6555 30.861 3.27 1.28
hamal 2.1196 23.462 2 1.15|sheratan 1.9107 20.808 2.64 .13|mesarthim 1.8922 19.294 3.9 -.04|bharani 2.833 27.261 3.63 -.1|diphda .7265 -17.987 2.02 1.02|menkar 3.038 4.09 2.53 1.64|mira 2.3224 -2.977 3.6 1.5|cursa 5.1308 -5.086 2.79 .13|zaurak 3.9672 -13.508 2.95 1.59|rana 3.7208 -9.763 3.54 .92
arneb 5.5455 -17.822 2.58 .21|nihal 5.4707 -20.759 2.84 .82|epsilon-lep 5.091 -22.371 3.19 1.46|mu-lep 5.2155 -16.206 3.31 -.11|zeta-lep 5.7826 -14.822 3.55 .1|gamma-lep 5.7411 -22.448 3.6 .47|eta-lep 5.9401 -14.168 3.71 .33|delta-lep 5.8553 -20.879 3.81 .99
phact 5.6608 -34.074 2.64 -.12|wazn 5.8493 -35.768 3.12 1.16|naos 8.0597 -40.003 2.25 -.26|pi-pup 7.2857 -37.097 2.7 1.62|tureis 8.1257 -24.304 2.81 .43|canopus 6.3992 -52.696 -.74 .15|fomalhaut 22.9608 -29.622 1.16 .09
eltanin 17.9434 51.489 2.23 1.52|rastaban 17.5072 52.301 2.79 .98|rasalhague 17.5822 12.56 2.07 .15|sabik 17.173 -15.725 2.43 .06|kornephoros 16.5037 21.49 2.77 .94|zeta-her 16.6881 31.603 2.81 .65|deneb-algedi 21.784 -16.127 2.85 .29|dabih 20.3502 -14.781 3.05 .79|sadalsuud 21.526 -5.571 2.9 .83|sadalmelik 22.0964 -.32 2.95 .98|alderamin 21.3097 62.586 2.44 .22|zubeneschamali 15.2834 -9.383 2.61 -.11|zubenelgenubi 14.848 -16.042 2.75 .15
`
  .trim()
  .split(/[|\n]/)
  .map((s) => {
    const [name, ra, dec, mag, bv] = s.trim().split(' ');
    return { name, ra: +ra, dec: +dec, mag: +mag, bv: +bv };
  });

/** Figures: strokes from star to star. name and says: what a visitor reads who points at one. touch: how large a target it is, for those that can be touched. */
export const FIGURES = {
  orion: {
    name: 'Orion',
    says: 'Look for three stars in a row. They are his belt',
    touch: 1.5,
    stars: ['betelgeuse', 'bellatrix', 'mintaka', 'alnilam', 'alnitak', 'saiph', 'rigel', 'meissa'],
    lines:
      'betelgeuse bellatrix mintaka alnilam alnitak betelgeuse|alnitak saiph rigel mintaka|betelgeuse meissa bellatrix|bellatrix tabit|pi1-ori pi2-ori tabit pi4-ori pi5-ori pi6-ori|betelgeuse mu-ori xi-ori chi2-ori|alnilam hatysa',
  },
  'seven-sisters': {
    name: 'The Seven Sisters',
    says: 'Most people count six. Try it',
    touch: 0.45,
    stars: ['atlas', 'alcyone', 'merope', 'electra', 'taygeta', 'maia'],
    lines: 'atlas alcyone merope electra taygeta maia alcyone',
  },
  taurus: {
    name: 'Taurus, the Bull',
    says: 'The orange star is his eye. He keeps it on the hat',
    stars: ['aldebaran', 'theta2-tau', 'gamma-tau', 'delta1-tau', 'ain', 'elnath', 'tianguan'],
    lines: 'tianguan aldebaran theta2-tau gamma-tau delta1-tau ain elnath|gamma-tau lambda-tau xi-tau',
  },
  twins: {
    name: 'The Twins',
    says: 'Two bright stars side by side, Castor and Pollux',
    touch: 1.0,
    stars: ['castor', 'pollux', 'alhena', 'mebsuta', 'tejat', 'wasat'],
    lines: 'castor tau-gem mebsuta tejat propus|mebsuta nu-gem|pollux wasat mekbuda alhena|wasat lambda-gem xi-gem|castor pollux',
  },
  'canis-major': {
    name: 'Orion’s big dog',
    says: 'He wears Sirius, the brightest star of the night',
    touch: 0.9,
    stars: ['sirius', 'mirzam', 'wezen', 'adhara', 'aludra'],
    lines: 'mirzam sirius omi2-cma wezen aludra|wezen adhara|sirius iota-cma muliphein sirius|adhara furud',
  },
  'canis-minor': {
    name: 'Orion’s little dog',
    says: 'Two stars have to do for a whole dog',
    stars: ['procyon', 'gomeisa'],
    lines: 'procyon gomeisa',
  },
  auriga: {
    name: 'Auriga',
    says: 'He drives a wagon, so he feels at home here',
    touch: 1.0,
    stars: ['capella', 'menkalinan', 'mahasim', 'elnath', 'hassaleh'],
    lines: 'capella menkalinan mahasim elnath hassaleh haedus capella',
  },
  perseus: {
    name: 'Perseus',
    says: 'One of his stars, Algol, winks about every three days',
    stars: ['mirfak', 'algol', 'zeta-per'],
    lines: 'eta-per gamma-per mirfak delta-per epsilon-per xi-per zeta-per|mirfak algol rho-per',
  },
  cassiopeia: {
    name: 'Cassiopeia',
    says: 'A big W. Wait half a night and it is an M',
    touch: 0.8,
    stars: ['caph', 'schedar', 'gamma-cas', 'ruchbah', 'segin'],
    lines: 'caph schedar gamma-cas ruchbah segin',
  },
  'big-dipper': {
    name: 'The Big Dipper',
    says: 'Follow the two stars at the end of the cup and you find north',
    touch: 1.3,
    stars: ['dubhe', 'merak', 'phecda', 'megrez', 'alioth', 'mizar', 'alkaid'],
    lines: 'dubhe merak phecda megrez alioth mizar alkaid|megrez dubhe',
  },
  'little-dipper': {
    name: 'The Little Dipper',
    says: 'The star at the tip of its handle is the North Star',
    stars: ['polaris', 'kochab', 'pherkad'],
    lines: 'polaris yildun epsilon-umi zeta-umi kochab pherkad eta-umi zeta-umi',
  },
  leo: {
    name: 'Leo, the Lion',
    says: 'When he climbs up in the evening, spring is on its way',
    touch: 1.1,
    stars: ['regulus', 'algieba', 'denebola', 'zosma'],
    lines: 'regulus eta-leo algieba adhafera rasalas epsilon-leo|algieba zosma denebola chertan regulus|zosma chertan',
  },
  pegasus: {
    name: 'Pegasus',
    says: 'A flying horse in the shape of a very large square',
    touch: 1.3,
    stars: ['markab', 'scheat', 'alpheratz', 'algenib'],
    lines: 'markab scheat alpheratz algenib markab homam biham enif|alpheratz delta-and mirach almach',
  },
  lepus: {
    name: 'Lepus, the Hare',
    says: 'He sits at Orion’s feet. The jackrabbits approve',
    stars: ['arneb', 'nihal'],
    lines: 'epsilon-lep mu-lep arneb nihal epsilon-lep|arneb zeta-lep eta-lep|nihal gamma-lep delta-lep zeta-lep',
  },
  lyra: {
    name: 'Lyra',
    says: 'A small harp with one very bright star, Vega',
    stars: ['vega', 'sheliak', 'sulafat'],
    lines: 'vega sheliak sulafat vega',
  },
  'northern-cross': {
    name: 'The Northern Cross',
    says: 'Some people see a swan that flies down the Milky Way',
    touch: 1.0,
    stars: ['deneb', 'sadr', 'albireo', 'aljanah', 'fawaris'],
    lines: 'deneb sadr albireo|aljanah sadr fawaris',
  },
  aquila: {
    name: 'Aquila, the Eagle',
    says: 'Altair is the bright one, with a small star on each side',
    stars: ['altair', 'tarazed', 'alshain'],
    lines: 'tarazed altair alshain|altair delta-aql lambda-aql|altair okab',
  },
  scorpius: {
    name: 'Scorpius',
    says: 'From here he only just looks over the edge of the prairie',
    stars: ['antares', 'shaula', 'sargas', 'dschubba'],
    lines: 'acrab dschubba pi-sco|dschubba sigma-sco antares tau-sco epsilon-sco mu1-sco zeta2-sco eta-sco sargas kappa-sco shaula lesath',
  },
  sagittarius: {
    name: 'The Teapot',
    says: 'It stands very low in the south in summer, and the Milky Way is its steam',
    stars: ['nunki', 'kaus-australis', 'ascella'],
    lines: 'kaus-borealis kaus-media kaus-australis ascella tau-sgr nunki phi-sgr kaus-borealis',
  },
  bootes: {
    name: 'Boötes',
    says: 'He looks more like a kite. The orange star is Arcturus',
    touch: 1.2,
    stars: ['arcturus', 'izar', 'seginus'],
    lines: 'arcturus izar delta-boo nekkar seginus arcturus muphrid',
  },
  corvus: {
    name: 'Corvus, the Crow',
    says: 'Four stars. In Calgary it would be a magpie',
    stars: ['gienah', 'algorab', 'kraz', 'minkar'],
    lines: 'gienah algorab kraz minkar gienah',
  },
  'winter-triangle': {
    name: 'The Winter Triangle',
    says: 'Betelgeuse, Sirius and Procyon',
    stars: ['betelgeuse', 'sirius', 'procyon'],
    lines: 'betelgeuse sirius procyon betelgeuse',
  },
  'winter-hexagon': {
    name: 'The Winter Hexagon',
    says: 'Six bright stars that take up half the sky',
    stars: ['capella', 'aldebaran', 'rigel', 'sirius', 'procyon', 'pollux'],
    lines: 'capella aldebaran rigel sirius procyon pollux capella',
  },
  'summer-triangle': {
    name: 'The Summer Triangle',
    says: 'Vega, Deneb and Altair. It comes with the warm nights',
    stars: ['vega', 'deneb', 'altair'],
    lines: 'vega deneb altair vega',
  },
};
export const ALIAS = {
  dipper: 'big-dipper',
  'ursa-major': 'big-dipper',
  pleiades: 'seven-sisters',
  sisters: 'seven-sisters',
  gemini: 'twins',
  cygnus: 'northern-cross',
  triangle: 'winter-triangle',
  teapot: 'sagittarius',
};
