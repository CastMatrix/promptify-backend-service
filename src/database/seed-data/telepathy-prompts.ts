import { randomUUID } from 'node:crypto';
import type { QueryInterface } from 'sequelize';

export interface SeedTelepathyPrompt {
  text: string;
  category: string;
}

/**
 * The telepathy prompt bank: 48 short, one-word-friendly prompts across
 * first thoughts, food & mood, places & dreams, and the two of you.
 * Both partners secretly type the first word that comes to mind; matching
 * builds the couple's streak.
 */
export const TELEPATHY_PROMPTS: SeedTelepathyPrompt[] = [
  // First Thought (13)
  { text: 'First fruit that pops into your head', category: 'First Thought' },
  { text: 'A colour that feels like Sunday morning', category: 'First Thought' },
  { text: 'First animal you would meet in a deep forest', category: 'First Thought' },
  { text: 'First song playing in your head right now', category: 'First Thought' },
  { text: 'A word for how today feels', category: 'First Thought' },
  { text: 'First flower that comes to mind', category: 'First Thought' },
  { text: 'Name a sound that means comfort', category: 'First Thought' },
  { text: 'First bird you would call a friend', category: 'First Thought' },
  { text: 'A shape that feels like a hug', category: 'First Thought' },
  { text: 'First word you would say to a puppy', category: 'First Thought' },
  { text: 'Name a weather that makes you happy', category: 'First Thought' },
  { text: 'First thing you notice about the sky', category: 'First Thought' },
  { text: 'First superhero power you would actually want', category: 'First Thought' },
  // Food & Mood (11)
  { text: 'A breakfast you could eat every day', category: 'Food & Mood' },
  { text: 'First snack for a rainy evening', category: 'Food & Mood' },
  { text: 'A drink you would order on the hottest day', category: 'Food & Mood' },
  { text: 'First dessert you dream about', category: 'Food & Mood' },
  { text: 'Name a midnight craving', category: 'Food & Mood' },
  { text: 'A fruit you would eat just for its colour', category: 'Food & Mood' },
  { text: 'First dish that tastes like home', category: 'Food & Mood' },
  { text: 'A spice that smells like celebration', category: 'Food & Mood' },
  { text: 'Name a tiny food luxury you cannot quit', category: 'Food & Mood' },
  { text: 'First thing you would bake on a lazy Sunday', category: 'Food & Mood' },
  { text: 'Name a flavour that tastes like summer', category: 'Food & Mood' },
  // Places & Dreams (11)
  { text: 'A city you would run away to together', category: 'Places & Dreams' },
  { text: 'First place you would visit in a time machine', category: 'Places & Dreams' },
  { text: 'Name a beach from your dreams', category: 'Places & Dreams' },
  { text: 'A mountain you would climb at sunrise', category: 'Places & Dreams' },
  { text: 'First window you would stare out of on a train', category: 'Places & Dreams' },
  { text: 'A village that feels like a storybook', category: 'Places & Dreams' },
  { text: 'Name a sky you would fall asleep under', category: 'Places & Dreams' },
  { text: 'First road you would take with no map', category: 'Places & Dreams' },
  { text: 'A café you could hide in for hours', category: 'Places & Dreams' },
  { text: 'Name a room where time slows down', category: 'Places & Dreams' },
  { text: 'A riverbank you would sit on forever', category: 'Places & Dreams' },
  // Us & Little Things (13)
  { text: 'First thing you would grab in a hurry', category: 'Us & Little Things' },
  { text: 'A smell that instantly feels like childhood', category: 'Us & Little Things' },
  { text: 'Name a tiny thing that always makes you smile', category: 'Us & Little Things' },
  { text: 'First gift you would give your younger self', category: 'Us & Little Things' },
  { text: 'A word for how love feels today', category: 'Us & Little Things' },
  { text: 'Name a place that feels like a hug', category: 'Us & Little Things' },
  { text: 'First thing you would do with a free evening', category: 'Us & Little Things' },
  { text: 'A sound you would never get tired of', category: 'Us & Little Things' },
  { text: 'Name a small habit you secretly love', category: 'Us & Little Things' },
  { text: 'First memory that makes you laugh out loud', category: 'Us & Little Things' },
  { text: 'A day you would relive exactly as it was', category: 'Us & Little Things' },
  { text: 'Name one thing you would never change about us', category: 'Us & Little Things' },
  { text: 'First thing you would whisper to the moon', category: 'Us & Little Things' },
];

export async function seedTelepathyPrompts(
  queryInterface: QueryInterface,
): Promise<void> {
  const now = new Date();
  await queryInterface.bulkDelete('telepathy_prompts', {});
  await queryInterface.bulkInsert(
    'telepathy_prompts',
    TELEPATHY_PROMPTS.map(prompt => ({
      id: randomUUID(),
      text: prompt.text,
      category: prompt.category,
      created_at: now,
      updated_at: now,
    })),
  );
}
