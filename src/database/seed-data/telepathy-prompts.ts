import { randomUUID } from 'node:crypto';
import type { QueryInterface } from 'sequelize';

export interface SeedTelepathyPrompt {
  text: string;
  category: string;
  options: [string, string, string, string];
  surprise?: boolean;
}

/**
 * Choice questions for Telepathy. Both partners pick privately; a match
 * means they chose the same answer, not that the relationship was scored.
 */
export const TELEPATHY_PROMPTS: SeedTelepathyPrompt[] = [
  {
    text: 'How should a slow evening begin?',
    category: 'romance',
    options: ['Candlelight', 'A walk', 'Cooking together', 'A film'],
  },
  {
    text: 'What feels most like affection?',
    category: 'romance',
    options: ['A long hug', 'A handwritten note', 'Time together', 'A small surprise'],
  },
  {
    text: 'Where would a perfect date happen?',
    category: 'romance',
    options: ['At home', 'By the water', 'In the city', 'Somewhere new'],
  },
  {
    text: 'What should a love note sound like?',
    category: 'romance',
    options: ['Soft', 'Funny', 'Honest', 'Short and sweet'],
  },
  {
    text: 'When do we feel closest?',
    category: 'romance',
    options: ['Morning', 'Late night', 'After a long day', 'On a trip'],
  },
  {
    text: 'What should we do on an anniversary?',
    category: 'romance',
    options: ['Stay in', 'Go out', 'Travel', 'Recreate a first date'],
  },
  {
    text: 'If one of us became famous, what for?',
    category: 'fun',
    options: ['Cooking', 'Singing', 'Being kind', 'Something ridiculous'],
  },
  {
    text: 'Who would last longer on a silly dare?',
    category: 'fun',
    options: ['Me', 'You', 'Neither of us', 'Whoever laughs first'],
  },
  {
    text: 'What would our couple nickname be?',
    category: 'fun',
    options: ['Chaos', 'Softies', 'Foodies', 'Night owls'],
  },
  {
    text: 'Which snack wins movie night?',
    category: 'fun',
    options: ['Popcorn', 'Chocolate', 'Chips', 'Fruit'],
  },
  {
    text: 'If we swapped lives for a day, what happens first?',
    category: 'fun',
    options: ['Sleep in', 'Cook', 'Dance', 'Call each other'],
  },
  {
    text: 'If our love were weather today, what is it?',
    category: 'fun',
    options: ['Sunshine', 'Warm rain', 'Thunder', 'A breeze'],
    surprise: true,
  },
  {
    text: 'What food could we eat every day?',
    category: 'everyday',
    options: ['Rice', 'Bread', 'Pasta', 'Fruit'],
  },
  {
    text: 'What starts the morning best?',
    category: 'everyday',
    options: ['Coffee', 'Tea', 'Water', 'A stretch'],
  },
  {
    text: 'Which chore feels least awful?',
    category: 'everyday',
    options: ['Dishes', 'Laundry', 'Cooking', 'Tidying'],
  },
  {
    text: 'What is the ideal weekend pace?',
    category: 'everyday',
    options: ['Slow', 'Busy', 'Half and half', 'Outdoors'],
  },
  {
    text: 'What do we say most?',
    category: 'everyday',
    options: ['I love you', 'Come here', "I'm hungry", "Let's go"],
  },
  {
    text: 'What should dinner feel like?',
    category: 'everyday',
    options: ['Quick', 'Homemade', 'Takeaway', 'A little feast'],
  },
  {
    text: 'Where should we travel next?',
    category: 'future',
    options: ['A beach', 'Mountains', 'A new city', 'Home and rest'],
  },
  {
    text: 'What would our dream home have?',
    category: 'future',
    options: ['A garden', 'A big kitchen', 'A quiet room', 'A view'],
  },
  {
    text: 'What should next year hold more of?',
    category: 'future',
    options: ['Travel', 'Rest', 'Adventures', 'Time together'],
  },
  {
    text: 'Which dream comes first?',
    category: 'future',
    options: ['A trip', 'A home', 'A shared project', 'A slower life'],
  },
  {
    text: 'Where would we watch a sunrise?',
    category: 'future',
    options: ['By the sea', 'On a hill', 'From our window', 'Somewhere unexpected'],
  },
  {
    text: 'What should we learn together?',
    category: 'future',
    options: ['Cooking', 'A language', 'Dancing', 'Something new'],
  },
  {
    text: 'What do we remember first about meeting?',
    category: 'memories',
    options: ['A smile', 'A laugh', 'The place', 'The feeling'],
  },
  {
    text: 'Which kind of memory should we make next?',
    category: 'memories',
    options: ['A trip', 'A quiet day', 'A celebration', 'An ordinary evening'],
  },
  {
    text: 'What belongs in our story forever?',
    category: 'memories',
    options: ['A song', 'A place', 'A joke', 'A promise'],
  },
  {
    text: 'Which photo feeling do we love most?',
    category: 'memories',
    options: ['Candid', 'Dressed up', 'Travel', 'At home'],
  },
  {
    text: 'What should we retell more often?',
    category: 'memories',
    options: ['How we met', 'A funny day', 'A hard day we got through', 'A small kindness'],
  },
  {
    text: 'If today became a memory, what would it be called?',
    category: 'memories',
    options: ['Soft', 'Bright', 'Funny', 'Close'],
    surprise: true,
  },
  {
    text: 'What makes a hard day easier?',
    category: 'deep',
    options: ['Being held', 'Being heard', 'A little space', 'Doing something together'],
  },
  {
    text: 'What does feeling loved look like?',
    category: 'deep',
    options: ['Presence', 'Words', 'Help', 'Touch'],
  },
  {
    text: 'What should we protect most?',
    category: 'deep',
    options: ['Trust', 'Play', 'Rest', 'Honesty'],
  },
  {
    text: 'When words are hard, what helps?',
    category: 'deep',
    options: ['A hug', 'A walk', 'A note', 'Just sitting together'],
  },
  {
    text: 'What do we want more of between us?',
    category: 'deep',
    options: ['Patience', 'Laughter', 'Depth', 'Ease'],
  },
  {
    text: 'What should we say more often?',
    category: 'deep',
    options: ['Thank you', "I'm proud of you", 'I need you', "I'm here"],
  },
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
      options: JSON.stringify(prompt.options),
      surprise: prompt.surprise === true,
      created_at: now,
      updated_at: now,
    })),
  );
}
