// What the globe says about itself in plain words: what it keeps, who can read it, and where somebody will listen.
import { HELPLINE_URL } from '../../shared/config.js';
import { h } from './dom.js';

const told = (name) => document.querySelector(`meta[name=${name}]`)?.content ?? '';

/** The helpline the server has been told to name (server/page.js writes it into the page's head), or else ours. */
export const helpline = () => told('helpline') || HELPLINE_URL;
/** One line that shows the way there, always: the filter that offers it beside a ballot cannot understand every cry for help. */
export const listeners = () => {
  const ours = helpline() === HELPLINE_URL;
  return h(
    'section',
    { class: 'sect small' },
    h(
      'p',
      {},
      'If something is too heavy to carry alone, there are people who will listen.',
      ours ? [' In Canada, call or text ', h('span', { class: 'whole', text: '9-8-8' }), ', any hour, free.'] : null,
    ),
    h(
      'p',
      {},
      h(
        'a',
        { class: 'btn', href: helpline(), target: '_blank', rel: 'noopener noreferrer' },
        h('span', { class: 'whole', text: ours ? 'More about 9-8-8' : 'Find somebody to talk to' }),
        h('span', { class: 'vh', text: ' (opens a new page)' }),
      ),
    ),
  );
};

export function privacy(ctx) {
  if (ctx.flags.guest) return ['You are here as a guest. Nothing is kept once this tab is closed.'];
  if (ctx.store?.kind !== 'api')
    return [
      'Your first name, your ballot and the secrets you found are kept in this browser and nowhere else. A ballot cast here lights a lamp, but it does not take part in the draw.',
      'Nothing is tracked. No email, no password.',
    ];
  return [
    'Kept are your first name, your time zone, the day you first came, your ballot, the secrets you found, and whose globe you have opened. No email, no password, and nothing is tracked.',
    'Your ballot is sealed until New Year. Then everybody sees the count, without names, and the first name of the person who was drawn. What you wrote on your ballot can be read by you and by the people who run this globe.',
    'Only the person who was drawn is asked for a full name and a way to reach them, and only to send them their globe.',
  ];
}
