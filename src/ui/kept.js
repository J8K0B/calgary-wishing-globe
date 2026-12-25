// What the globe says about itself in plain words: what it keeps, who can read it, and where somebody will listen.
// The server knows some of it better than the page, and writes it into the page's head (server/page.js).
import { HELPLINE_URL } from '../../shared/config.js';
import { h } from './dom.js';

const told = (name) => document.querySelector(`meta[name=${name}]`)?.content ?? '';
/** Said wherever a wish is about to be kept, if its keeper lets an outside service compare the wishes; else nothing. */
export const outside = () =>
  told('meaning') === 'outside'
    ? 'To find wishes that mean the same, the globe also sends their words, and nothing else about you, to an outside service that its keeper has chosen.'
    : '';

/** The directory of helplines the keeper has chosen, or else ours. */
export const helpline = () => told('helpline') || HELPLINE_URL;
/** One quiet line that shows the way there, always, for the filter that offers it beside a wish cannot understand every cry for help. */
export const listeners = () =>
  h(
    'section',
    { class: 'sect small' },
    h('p', { text: 'If a wish ever feels too heavy to carry alone, there are people who will listen.' }),
    h(
      'p',
      {},
      h(
        'a',
        { class: 'btn', href: helpline(), target: '_blank', rel: 'noopener noreferrer' },
        'Find someone to talk to',
        h('span', { class: 'vh', text: ' (opens a new page)' }),
      ),
    ),
  );

export function privacy(ctx) {
  if (ctx.flags.guest) return ['You are here as a guest. Nothing is kept once this tab is closed.'];
  if (ctx.store?.kind !== 'api')
    return [
      'Your first name, your wishes and your stamps are kept in this browser and nowhere else. Nobody can read them but you.',
      'Nothing is tracked. No email, no password.',
    ];
  const reading = `Your wishes can be read by you and by this globe’s keeper.${outside() ? ` ${outside()}` : ''}`;
  return [
    'Your first name, your time zone, the day you first came, your wishes, your stamps, and whose globe you have opened. No email, no address, nothing is tracked.',
    `${reading} If someone shares your wish, the globe tells each of you the other’s first name and, if you both wished the same, the other’s wish. A wish that names somebody is shown to that person alone, and only if they have made one that names you.`,
  ];
}
