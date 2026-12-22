// Shared by the player’s What’s New card, the admin preview, and local previews.
export const PREMIUM_GIFT_DRAFT = Object.freeze({
  title: 'A New Year’s gift',
  body: 'Create an account before January 1, 2027, at 12:00 a.m. New York time to get Premium for life. Tell your friends so they can get it too!',
});

const giftArt = `<svg class="news-gift-art" viewBox="0 0 300 108" width="300" height="108" aria-hidden="true" focusable="false">
  <g stroke="var(--ink, #161210)" stroke-width="2" stroke-linejoin="round">
    <path fill="var(--sea-2, #58a8cf)" d="M34 35l3 9 9 3-9 3-3 9-3-9-9-3 9-3zM258 57l3 8 8 3-8 3-3 8-3-8-8-3 8-3z"/>
    <path fill="none" stroke-linecap="round" d="m38 77 7-4m-1 15 6-1m213-55 8-4m-17 0 3-8"/>
    <circle fill="var(--green, #4e9d3a)" cx="51" cy="26" r="3"/><circle fill="var(--green, #4e9d3a)" cx="281" cy="55" r="4"/>
  </g>
  <g transform="translate(74 13) rotate(-12 43 41)">
    <rect x="4" y="5" width="84" height="81" rx="14" fill="var(--ink, #161210)"/>
    <rect width="84" height="81" rx="14" fill="var(--x-soft, #f9c7b6)" stroke="var(--ink, #161210)" stroke-width="3"/>
    <path d="m15 24 11-10 16 18 17-18 11 10-18 16 18 17-11 11-17-18-16 18-11-11 17-17z" fill="var(--x, #e5432a)" stroke="var(--ink, #161210)" stroke-width="3" stroke-linejoin="round"/>
    <path d="m24 24 5 5m29-5-5 5" stroke="var(--paper, #fff8e8)" stroke-width="3" stroke-linecap="round"/>
  </g>
  <g transform="translate(144 12) rotate(10 43 41)">
    <rect x="4" y="5" width="84" height="81" rx="14" fill="var(--ink, #161210)"/>
    <rect width="84" height="81" rx="14" fill="var(--o-soft, #fbe39a)" stroke="var(--ink, #161210)" stroke-width="3"/>
    <circle cx="42" cy="40.5" r="24" fill="none" stroke="var(--ink, #161210)" stroke-width="18"/>
    <circle cx="42" cy="40.5" r="24" fill="none" stroke="var(--o, #f6c21b)" stroke-width="12"/>
    <path d="M23 34a21 21 0 0 1 14-14" fill="none" stroke="var(--paper, #fff8e8)" stroke-width="3" stroke-linecap="round"/>
    <path d="M60 46a21 21 0 0 1-14 15" fill="none" stroke="var(--ink, #161210)" stroke-opacity=".25" stroke-width="3" stroke-linecap="round"/>
  </g>
</svg>`;

const escapeText = text => text.replace(/[&<>]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[ch]);
const gamePlaceholder = `<svg viewBox="0 0 56 56" width="56" height="56" aria-hidden="true" focusable="false">
  <path d="M18 8v40M38 8v40M8 18h40M8 38h40" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>
</svg>`;

// gameName supplies plain text for a known ID. gameArt may supply trusted miniature markup for that ID.
export function renderNewsVisual(visual, { gameName, gameArt, early } = {}) {
  if (visual?.kind === 'premium-gift') return `<div class="news-visual news-visual-gift">
    ${giftArt}<strong class="news-gift-title">${early === true ? 'You’ve been gifted lifetime Premium' : 'Lifetime Premium for founding members'}</strong>
    <ul class="news-gift-features"><li>Vote for games to be added and removed each week</li><li>Customize your X and O marks</li></ul>
  </div>`;
  if (visual?.kind !== 'game' || typeof visual.game !== 'string') return '';
  const name = gameName?.(visual.game);
  if (typeof name !== 'string' || !name) return '';
  return `<div class="news-visual news-visual-game"><div class="news-visual-art">${gameArt?.(visual.game) || gamePlaceholder}</div>
    <b class="news-visual-name">${escapeText(name)}</b></div>`;
}
