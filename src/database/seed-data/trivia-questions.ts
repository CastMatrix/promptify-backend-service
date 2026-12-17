import { randomUUID } from 'node:crypto';
import type { QueryInterface } from 'sequelize';

export interface SeedTriviaQuestion {
  prompt: string;
  options: string[];
  correctIndex: number;
  category: string;
}

/**
 * The couple-trivia bank: 50 couples-friendly general questions across
 * travel, food, arts, nature, science, history and games. Options are
 * written in mixed positions; the server shuffles them again per round.
 */
export const TRIVIA_QUESTIONS: SeedTriviaQuestion[] = [
  // Geography & travel (8)
  { prompt: 'What is the capital city of Australia?', options: ['Sydney', 'Canberra', 'Melbourne', 'Perth'], correctIndex: 1, category: 'Geography' },
  { prompt: 'Istanbul straddles the border between which two continents?', options: ['Europe and Asia', 'Asia and Africa', 'Europe and Africa', 'Asia and Oceania'], correctIndex: 0, category: 'Geography' },
  { prompt: 'Which is the largest desert on Earth?', options: ['Sahara', 'Gobi', 'Antarctic desert', 'Arabian'], correctIndex: 2, category: 'Geography' },
  { prompt: 'Mount Kilimanjaro stands in which African country?', options: ['Kenya', 'Ethiopia', 'Tanzania', 'Uganda'], correctIndex: 2, category: 'Geography' },
  { prompt: 'Which country has the largest population in Africa?', options: ['Egypt', 'Nigeria', 'Ethiopia', 'South Africa'], correctIndex: 1, category: 'Geography' },
  { prompt: 'The Danube River empties into which sea?', options: ['Mediterranean Sea', 'Caspian Sea', 'Baltic Sea', 'Black Sea'], correctIndex: 3, category: 'Geography' },
  { prompt: 'Which country has the most natural lakes in the world?', options: ['Russia', 'Canada', 'Finland', 'United States'], correctIndex: 1, category: 'Geography' },
  { prompt: 'In which country is the ancient city of Petra?', options: ['Jordan', 'Egypt', 'Lebanon', 'Syria'], correctIndex: 0, category: 'Geography' },
  // Food & drink (7)
  { prompt: 'Tiramisu comes from which country?', options: ['France', 'Greece', 'Italy', 'Spain'], correctIndex: 2, category: 'Food & Drink' },
  { prompt: 'Botanically speaking, which of these fruits is a true berry?', options: ['Strawberry', 'Raspberry', 'Banana', 'Cherry'], correctIndex: 2, category: 'Food & Drink' },
  { prompt: 'Marzipan is made mainly from which nut?', options: ['Walnut', 'Almond', 'Pistachio', 'Hazelnut'], correctIndex: 1, category: 'Food & Drink' },
  { prompt: 'Which country drinks the most tea per person?', options: ['China', 'India', 'Turkey', 'United Kingdom'], correctIndex: 2, category: 'Food & Drink' },
  { prompt: 'Couscous is made from semolina milled from which grain?', options: ['Rice', 'Millet', 'Wheat', 'Corn'], correctIndex: 2, category: 'Food & Drink' },
  { prompt: 'Saffron is harvested from the flowers of which plant?', options: ['Orchid', 'Lavender', 'Iris', 'Crocus'], correctIndex: 3, category: 'Food & Drink' },
  { prompt: 'A baker\u2019s dozen adds how many extra items to twelve?', options: ['One', 'Two', 'Three', 'None'], correctIndex: 0, category: 'Food & Drink' },
  // Film, music & arts (8)
  { prompt: 'Who painted the ceiling of the Sistine Chapel?', options: ['Raphael', 'Michelangelo', 'Da Vinci', 'Rembrandt'], correctIndex: 1, category: 'Film & Music' },
  { prompt: 'The Beatles formed in which English city?', options: ['Liverpool', 'Manchester', 'Leeds', 'Sheffield'], correctIndex: 0, category: 'Film & Music' },
  { prompt: 'How many symphonies did Beethoven compose?', options: ['Seven', 'Eight', 'Nine', 'Eleven'], correctIndex: 2, category: 'Film & Music' },
  { prompt: 'Which film won the very first Academy Award for Best Picture?', options: ['Sunrise', 'Wings', 'Metropolis', 'The Jazz Singer'], correctIndex: 1, category: 'Film & Music' },
  { prompt: 'Which composer wrote \u2018The Four Seasons\u2019?', options: ['Bach', 'Mozart', 'Vivaldi', 'Handel'], correctIndex: 2, category: 'Film & Music' },
  { prompt: 'How many keys does a standard piano have in total?', options: ['76', '88', '96', '104'], correctIndex: 1, category: 'Film & Music' },
  { prompt: 'Shakespeare\u2019s Romeo and Juliet is set in which Italian city?', options: ['Venice', 'Florence', 'Verona', 'Naples'], correctIndex: 2, category: 'Film & Music' },
  { prompt: 'Who released the best-selling album \u2018Thriller\u2019 in 1982?', options: ['Prince', 'Michael Jackson', 'Madonna', 'Stevie Wonder'], correctIndex: 1, category: 'Film & Music' },
  // Nature & animals (7)
  { prompt: 'How many hearts does an octopus have?', options: ['One', 'Two', 'Three', 'Four'], correctIndex: 2, category: 'Nature' },
  { prompt: 'Bamboo belongs to which plant family?', options: ['Grass', 'Fern', 'Palm', 'Reed'], correctIndex: 0, category: 'Nature' },
  { prompt: 'What is a group of crows called?', options: ['A flock', 'A murder', 'A parliament', 'A colony'], correctIndex: 1, category: 'Nature' },
  { prompt: 'Which mammal is the only one that can truly fly?', options: ['Flying lemur', 'Sugar glider', 'Bat', 'Flying squirrel'], correctIndex: 2, category: 'Nature' },
  { prompt: 'Koalas can sleep for up to how many hours a day?', options: ['8 hours', '12 hours', '16 hours', '20 hours'], correctIndex: 3, category: 'Nature' },
  { prompt: 'Which ocean is the largest on Earth?', options: ['Atlantic', 'Indian', 'Arctic', 'Pacific'], correctIndex: 3, category: 'Nature' },
  { prompt: 'Which animal can sleep (estivate) for up to three years at a time?', options: ['Bear', 'Snail', 'Frog', 'Koala'], correctIndex: 1, category: 'Nature' },
  // Science & space (7)
  { prompt: 'Which gas makes up most of Earth\u2019s atmosphere?', options: ['Oxygen', 'Carbon dioxide', 'Nitrogen', 'Argon'], correctIndex: 2, category: 'Science & Space' },
  { prompt: 'Sunlight takes about how long to reach Earth?', options: ['8 seconds', '8 minutes', '1 hour', '24 hours'], correctIndex: 1, category: 'Science & Space' },
  { prompt: 'How many moons does Mars have?', options: ['None', 'One', 'Two', 'Five'], correctIndex: 2, category: 'Science & Space' },
  { prompt: 'Which planet has the widest ring system?', options: ['Jupiter', 'Uranus', 'Neptune', 'Saturn'], correctIndex: 3, category: 'Science & Space' },
  { prompt: 'Which metal is liquid at room temperature?', options: ['Iron', 'Mercury', 'Copper', 'Aluminium'], correctIndex: 1, category: 'Science & Space' },
  { prompt: 'Which organ in the human body produces insulin?', options: ['Liver', 'Pancreas', 'Kidney', 'Spleen'], correctIndex: 1, category: 'Science & Space' },
  { prompt: 'What is the chemical symbol for gold?', options: ['Ag', 'Fe', 'Au', 'Pb'], correctIndex: 2, category: 'Science & Space' },
  // History & culture (7)
  { prompt: 'In which year did humans first land on the Moon?', options: ['1959', '1965', '1969', '1975'], correctIndex: 2, category: 'History & Culture' },
  { prompt: 'The first modern Olympic Games in 1896 were held in which country?', options: ['Italy', 'Greece', 'France', 'United Kingdom'], correctIndex: 1, category: 'History & Culture' },
  { prompt: 'Johannes Gutenberg is known for developing which technology in Europe?', options: ['Steam engine', 'Telescope', 'Movable-type printing press', 'Compass'], correctIndex: 2, category: 'History & Culture' },
  { prompt: 'Paper was first invented in which ancient civilization?', options: ['Egypt', 'China', 'Greece', 'India'], correctIndex: 1, category: 'History & Culture' },
  { prompt: 'The Colosseum in Rome was built by which empire?', options: ['Byzantine Empire', 'Ottoman Empire', 'Roman Empire', 'Persian Empire'], correctIndex: 2, category: 'History & Culture' },
  { prompt: 'Which language has the most native speakers worldwide?', options: ['English', 'Spanish', 'Hindi', 'Mandarin Chinese'], correctIndex: 3, category: 'History & Culture' },
  { prompt: 'The moai statues of Easter Island were carved by which people?', options: ['Inca', 'Maya', 'Rapa Nui', 'Aztec'], correctIndex: 2, category: 'History & Culture' },
  // Sport & games (6)
  { prompt: 'In tennis, what is a score of zero called?', options: ['Nil', 'Love', 'Duck', 'Blank'], correctIndex: 1, category: 'Sport & Games' },
  { prompt: 'How often are the Summer Olympic Games held?', options: ['Every two years', 'Every three years', 'Every four years', 'Every five years'], correctIndex: 2, category: 'Sport & Games' },
  { prompt: 'Which chess piece can only move diagonally?', options: ['Bishop', 'Knight', 'Rook', 'Pawn'], correctIndex: 0, category: 'Sport & Games' },
  { prompt: 'How many rings appear on the Olympic flag?', options: ['Three', 'Four', 'Five', 'Six'], correctIndex: 2, category: 'Sport & Games' },
  { prompt: 'A marathon is roughly how many kilometres?', options: ['26 km', '32 km', '42 km', '52 km'], correctIndex: 2, category: 'Sport & Games' },
  { prompt: 'How many players does a football (soccer) team field at the start of a match?', options: ['Nine', 'Ten', 'Eleven', 'Twelve'], correctIndex: 2, category: 'Sport & Games' },
];

/** Replaces the bank wholesale so re-seeding stays in sync with this file. */
export async function seedTriviaQuestions(
  queryInterface: QueryInterface,
): Promise<void> {
  const now = new Date();
  await queryInterface.bulkDelete('trivia_questions', {});
  await queryInterface.bulkInsert(
    'trivia_questions',
    TRIVIA_QUESTIONS.map(question => ({
      id: randomUUID(),
      prompt: question.prompt,
      options: JSON.stringify(question.options),
      correct_index: question.correctIndex,
      category: question.category,
      created_at: now,
      updated_at: now,
    })),
  );
}
