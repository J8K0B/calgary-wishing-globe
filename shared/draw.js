// "How the draw works": one text for the page /draw of the server (server/draw-page.js) and for the slip in the globe, which has to say
// the same where there is no server. It describes what shared/ledger.js and server/store.js do, so whoever changes a rule there changes it here.
//
//   howTheDrawWorks({ closesAt, closed, counted, sponsor, contact, rulesUrl })
//     -> { title, lead, parts: [{ title, text: [...] }] }    a paragraph is a string, or { text, href } for a line that is a link
//
// It is an explanation in plain words. It is no legal advice, and it does not take the place of the rules an organizer has to publish.
import { CHANGEOVER_AT, CLAIM_DAYS, UTC_OFFSET, calgaryDay } from './config.js';

const wall = new Intl.DateTimeFormat('en-CA', { timeZone: 'UTC', dateStyle: 'long', timeStyle: 'short' });
/** "January 8, 2027 at 6:00 p.m.", as a clock in Calgary shows it. */
export const calgaryTime = (ms) => wall.format(ms + UTC_OFFSET * 3.6e6);

/** A link for what an organizer has given as a contact: an email address, a page or a phone number. '' for anything else, a postal address for instance. */
export function contactLink(contact) {
  const c = String(contact ?? '').trim();
  if (/^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(c)) return `mailto:${c}`;
  if (/^https?:\/\/\S+$/i.test(c)) return c;
  return /^\+?[\d\s().-]{7,}$/.test(c) ? `tel:${c.replace(/[^\d+]/g, '')}` : '';
}

export function howTheDrawWorks({
  closesAt = Date.parse(CHANGEOVER_AT),
  closed = false,
  counted = true,
  sponsor = '',
  contact = '',
  rulesUrl = '',
} = {}) {
  const day = calgaryDay(closesAt),
    turn = day.endsWith('-01-01') && closesAt === Date.parse(`${day}T00:00:00Z`) - UTC_OFFSET * 3.6e6,
    year = day.slice(0, 4),
    when = turn
      ? `at midnight in Calgary, as ${year} ${closed ? 'began' : 'begins'}`
      : `on ${calgaryTime(closesAt).replace(/(\d{4})\D+(\d+:)/, '$1 at $2')}, Calgary time`,
    href = contactLink(contact);
  return {
    title: 'How the draw works',
    lead: counted
      ? 'One ballot each. One name out of the hat. One snow globe made only for the winner.'
      : 'This globe runs in your browser alone. A ballot cast here stays here and is not in the draw. This is how it goes where ballots are counted.',
    parts: [
      {
        title: 'Who may vote',
        text: [
          'Anyone who opens this globe and gives a first name. One person, one ballot. If somebody casts more, the extra ones can be taken out.',
          closed
            ? 'Until the vote closed, a ballot could be changed as often as its owner liked. It stayed the same ballot.'
            : 'You can change your ballot as often as you like until the vote closes. It stays the same ballot.',
          'There is nothing to buy, and nothing you could buy would help.',
        ],
      },
      {
        title: closed ? 'When it closed' : 'When it closes',
        text: [
          `The vote ${closed ? 'closed' : 'closes'} ${when}. That is the same moment everywhere on earth.`,
          closed
            ? 'Until then the globe said how many people had voted and nothing about what they had voted for. Now it shows every count.'
            : 'Until then the globe says how many people have voted, and nothing about what they voted for.',
          `The ballots lie in a file on the server. Whoever looks after the globe could open that file. ${
            closed ? 'The globe itself never tells who voted for what.' : 'The globe itself tells nobody.'
          }`,
        ],
      },
      {
        title: 'How one name is drawn',
        text: [
          'As soon as the vote has closed, the server puts every ballot into the hat once and draws one. It uses the kind of random numbers that computers keep for secret keys, so nobody can guess or steer it.',
          'Every ballot has the same chance, whatever it was cast for, whatever was written beside it, and however early or late it came.',
          'The draw is written down before anybody hears of it, and it is held once. Another name is drawn only if the winner gives up the prize, does not answer in time, or turns out to have cast more than one ballot.',
        ],
      },
      {
        title: 'If it is you',
        text: [
          'The globe does not know how to reach you, so nobody will call or write. Come back after the draw, on the same device or with the three words of your hat check. A letter will be waiting.',
          'The winner’s letter asks for a full name, an email address or a phone number, and what should be inside the globe.',
          'It also asks a short sum. Canada restricts prize draws decided by pure chance, so organizers add a little math. A pencil is allowed.',
          `There are ${CLAIM_DAYS} days to answer. The others hear the winner’s first name only if the winner says yes to that.`,
        ],
      },
      {
        title: 'What is kept',
        text: [
          'Your first name, your time zone, the day you first came, your ballot, the secrets you have found, and whose globe you have opened. There is no account and no password, and the globe writes down no internet addresses.',
          'What the winner sends in lies in a file of its own, for making and sending the prize. The globe shows it to nobody but the winner.',
          'You can delete all of it yourself, at the end of the globe’s settings. Your ballot leaves the hat with it.',
        ],
      },
      {
        title: 'Who holds the draw',
        text: [
          sponsor
            ? `This draw is held by ${sponsor}.`
            : !counted
              ? 'Where ballots are counted, this is where the organizer is named.'
              : closed
                ? 'The organizer has not been named here yet.'
                : 'The organizer will be named here before the draw.',
          ...(contact ? [href ? { text: `Questions? ${contact}`, href } : `Questions? ${contact}`] : []),
          ...(rulesUrl ? [{ text: 'Read the full rules', href: rulesUrl }] : []),
          rulesUrl
            ? 'This page says in plain words how the globe works. Where it and the full rules differ, the full rules count.'
            : 'This page says in plain words how the globe works. If the organizer publishes full rules, those count.',
        ],
      },
    ],
  };
}
