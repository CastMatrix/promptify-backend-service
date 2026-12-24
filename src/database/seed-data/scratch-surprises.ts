import { randomUUID } from 'node:crypto';
import type { QueryInterface } from 'sequelize';

export interface SeedScratchSurprise {
  text: string;
  category: string;
}

/**
 * The scratch-off surprise bank: 32 little hidden treats dealt under the
 * foil — sweet notes, tiny dates and at-home treats. The text stays
 * server-side until the foil is rubbed away and the card reveals.
 */
export const SCRATCH_SURPRISES: SeedScratchSurprise[] = [
  // Sweet Notes (11)
  { text: 'Meet me at Cubbon Park at 7 — snacks are on me', category: 'Sweet Notes' },
  { text: 'A hug coupon: redeemable anytime, no expiry date', category: 'Sweet Notes' },
  { text: 'You are someone\'s favourite notification', category: 'Sweet Notes' },
  { text: 'Hidden note: check the lid of the blue jar', category: 'Sweet Notes' },
  { text: 'Tonight\'s last text gets an extra-long reply', category: 'Sweet Notes' },
  { text: 'You get to pick how we celebrate this Friday', category: 'Sweet Notes' },
  { text: 'One (1) free "you were right" — valid forever', category: 'Sweet Notes' },
  { text: 'Your laugh is the best sound in this house', category: 'Sweet Notes' },
  { text: 'Dinner is on whoever dealt this card', category: 'Sweet Notes' },
  { text: 'Write each other a note before bed tonight', category: 'Sweet Notes' },
  { text: 'This card hides: you look great today', category: 'Sweet Notes' },
  // Little Dates (11)
  { text: 'Sunset walk with cutting chai — today, 6:30 PM', category: 'Little Dates' },
  { text: 'Ice-cream run: first one there picks the flavour', category: 'Little Dates' },
  { text: 'A drive with no destination, playlist rules apply', category: 'Little Dates' },
  { text: 'Bookshop date: each picks a book for the other', category: 'Little Dates' },
  { text: 'Street-food crawl — loser pays for the last vada pav', category: 'Little Dates' },
  { text: 'Photo walk: best picture of the day wins coffee', category: 'Little Dates' },
  { text: 'Lake-side evening, questions optional, snacks mandatory', category: 'Little Dates' },
  { text: 'Market morning: find the ugliest vegetable, winner', category: 'Little Dates' },
  { text: 'A song swap: trade playlists and walk the block', category: 'Little Dates' },
  { text: 'Stargazing from the terrace, blankets included', category: 'Little Dates' },
  { text: 'One-hour city loop on two bikes, chai at the end', category: 'Little Dates' },
  // At-Home Treats (10)
  { text: 'Breakfast in bed is officially on its way', category: 'At-Home Treats' },
  { text: 'Movie night: the other person picks, no vetoes', category: 'At-Home Treats' },
  { text: 'Maggi at midnight, made together, eaten on the floor', category: 'At-Home Treats' },
  { text: 'Karaoke hour: loser makes tomorrow\'s tea', category: 'At-Home Treats' },
  { text: 'Fort night: couch cushions, fairy lights, popcorn', category: 'At-Home Treats' },
  { text: 'You pick tonight\'s dessert — store run included', category: 'At-Home Treats' },
  { text: 'Dance break in the kitchen, one full song, no skipping', category: 'At-Home Treats' },
  { text: 'Board-game rematch: winner chooses breakfast', category: 'At-Home Treats' },
  { text: 'Candle-lit dinner at home, phones in another room', category: 'At-Home Treats' },
  { text: 'Pancake Sunday moved to today. You\'re welcome', category: 'At-Home Treats' },
];

export async function seedScratchSurprises(
  queryInterface: QueryInterface,
): Promise<void> {
  const now = new Date();
  await queryInterface.bulkDelete('scratch_surprises', {});
  await queryInterface.bulkInsert(
    'scratch_surprises',
    SCRATCH_SURPRISES.map(surprise => ({
      id: randomUUID(),
      text: surprise.text,
      category: surprise.category,
      created_at: now,
      updated_at: now,
    })),
  );
}
