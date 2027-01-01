import { randomUUID } from 'node:crypto';
import type { QueryInterface } from 'sequelize';

export interface SeedTriviaQuestion {
  prompt: string;
  guessPrompt: string;
  options: string[];
  category: string;
  kind: 'predict' | 'shared';
  revealNote: string;
}

/**
 * Couple trivia: questions about the two of you, not general knowledge.
 * Predict questions are answered by one partner and guessed by the other.
 * Shared questions ask both of you the same thing about your story.
 */
export const TRIVIA_QUESTIONS: SeedTriviaQuestion[] = [
  // About me
  {
    prompt: "What's your favourite food?",
    guessPrompt: "What's your partner's favourite food?",
    options: ['Something spicy', 'Comfort food', 'Something sweet', 'A home-cooked meal'],
    category: 'aboutMe',
    kind: 'predict',
    revealNote: 'Now you know what to cook on a slow evening.',
  },
  {
    prompt: 'How do you most like to spend a free Sunday?',
    guessPrompt: "How does your partner most like to spend a free Sunday?",
    options: ['Sleeping in', 'Going out', 'A quiet day at home', 'Seeing friends'],
    category: 'aboutMe',
    kind: 'predict',
    revealNote: 'A Sunday plan is easier when you both know the pace.',
  },
  {
    prompt: "What's your ideal weekend plan?",
    guessPrompt: "What's your partner's ideal weekend plan?",
    options: ['A cozy movie night', 'A spontaneous road trip', 'Exploring a new cafe', 'Staying home together'],
    category: 'aboutMe',
    kind: 'predict',
    revealNote: 'Save their answer for the next free weekend.',
  },
  {
    prompt: 'What drink do you reach for first?',
    guessPrompt: 'What drink does your partner reach for first?',
    options: ['Coffee', 'Tea', 'Something cold', 'Water, honestly'],
    category: 'aboutMe',
    kind: 'predict',
    revealNote: 'Next time, order theirs without asking.',
  },
  {
    prompt: 'When you are tired, what helps most?',
    guessPrompt: 'When your partner is tired, what helps most?',
    options: ['Quiet', 'A hug', 'Food', 'A walk'],
    category: 'aboutMe',
    kind: 'predict',
    revealNote: 'This is a small way to take care of each other.',
  },
  {
    prompt: "What's your favourite time of day?",
    guessPrompt: "What's your partner's favourite time of day?",
    options: ['Early morning', 'Afternoon', 'Evening', 'Late night'],
    category: 'aboutMe',
    kind: 'predict',
    revealNote: 'Plan the next call for the hour they like best.',
  },

  // Our story
  {
    prompt: 'Where did you two first meet?',
    guessPrompt: 'Where did you two first meet?',
    options: ['Through friends', 'At work or school', 'Online', 'Somewhere unexpected'],
    category: 'ourStory',
    kind: 'shared',
    revealNote: 'Tell the story again, even if you both remember it.',
  },
  {
    prompt: 'Who made the first move?',
    guessPrompt: 'Who made the first move?',
    options: ['You did', 'Your partner did', 'It was mutual', 'You still debate it'],
    category: 'ourStory',
    kind: 'shared',
    revealNote: 'However it started, you both kept choosing it.',
  },
  {
    prompt: 'What was your first date like?',
    guessPrompt: 'What was your first date like?',
    options: ['Food and a long talk', 'A walk', 'A movie', 'Something unplanned'],
    category: 'ourStory',
    kind: 'shared',
    revealNote: 'Recreate a little piece of that first day.',
  },
  {
    prompt: 'When did it start to feel serious?',
    guessPrompt: 'When did it start to feel serious?',
    options: ['Early on', 'After a trip', 'After meeting family', 'Slowly, over time'],
    category: 'ourStory',
    kind: 'shared',
    revealNote: 'The moment you each remember may be different, and that is fine.',
  },
  {
    prompt: 'What song feels like the start of you two?',
    guessPrompt: 'What song feels like the start of you two?',
    options: ['A love song', 'Something upbeat', 'A song from that year', 'You do not have one yet'],
    category: 'ourStory',
    kind: 'shared',
    revealNote: 'Play it tonight, even if you picked different songs.',
  },
  {
    prompt: 'What do you two still laugh about from the beginning?',
    guessPrompt: 'What do you two still laugh about from the beginning?',
    options: ['A nervous moment', 'A mix-up', 'Something one of you said', 'A photo'],
    category: 'ourStory',
    kind: 'shared',
    revealNote: 'Keep the stories that still make you both laugh.',
  },

  // Memories
  {
    prompt: 'What was your first trip together?',
    guessPrompt: 'What was your first trip together?',
    options: ['A nearby getaway', 'A city visit', 'Somewhere by water', 'You have not travelled yet'],
    category: 'memories',
    kind: 'shared',
    revealNote: 'Look at one photo from that trip, or plan the first one.',
  },
  {
    prompt: 'Which shared day do you replay most?',
    guessPrompt: 'Which shared day do you replay most?',
    options: ['A birthday', 'A quiet ordinary day', 'A celebration', 'A hard day you got through'],
    category: 'memories',
    kind: 'shared',
    revealNote: 'Ask why that day stayed with them.',
  },
  {
    prompt: 'Where were you the first time you said I love you?',
    guessPrompt: 'Where were you the first time you said I love you?',
    options: ['At home', 'Out somewhere', 'On a call', 'You have not said it that way'],
    category: 'memories',
    kind: 'shared',
    revealNote: 'If the places differ, hear both versions.',
  },
  {
    prompt: 'What small gift still means a lot?',
    guessPrompt: 'What small gift still means a lot?',
    options: ['A letter', 'Something handmade', 'Food', 'Time together'],
    category: 'memories',
    kind: 'shared',
    revealNote: 'The gift mattered less than being remembered.',
  },
  {
    prompt: 'Which photo of you two is the favourite?',
    guessPrompt: 'Which photo of you two is the favourite?',
    options: ['A dressed-up day', 'A silly one', 'A travel photo', 'An everyday picture'],
    category: 'memories',
    kind: 'shared',
    revealNote: 'Send each other the photo you had in mind.',
  },
  {
    prompt: 'What meal do you both remember?',
    guessPrompt: 'What meal do you both remember?',
    options: ['A first dinner', 'A holiday meal', 'Late-night food', 'Something you cooked'],
    category: 'memories',
    kind: 'shared',
    revealNote: 'Make it again if you can.',
  },

  // This or that
  {
    prompt: 'Beach or mountains?',
    guessPrompt: 'Would your partner pick the beach or the mountains?',
    options: ['Beach', 'Mountains', 'Either, with you', 'A city instead'],
    category: 'thisOrThat',
    kind: 'predict',
    revealNote: 'The place matters less than going together.',
  },
  {
    prompt: 'Night in or night out?',
    guessPrompt: 'Would your partner pick a night in or a night out?',
    options: ['Night in', 'Night out', 'Depends on the week', 'A little of both'],
    category: 'thisOrThat',
    kind: 'predict',
    revealNote: 'Match the next plan to the answer, not the habit.',
  },
  {
    prompt: 'Sunrise or late night?',
    guessPrompt: 'Is your partner more sunrise or late night?',
    options: ['Sunrise', 'Late night', 'Neither', 'Both, on different days'],
    category: 'thisOrThat',
    kind: 'predict',
    revealNote: 'Meet them in the hour they actually enjoy.',
  },
  {
    prompt: 'Sweet or savoury?',
    guessPrompt: 'Does your partner lean sweet or savoury?',
    options: ['Sweet', 'Savoury', 'Both', 'Whatever is warm'],
    category: 'thisOrThat',
    kind: 'predict',
    revealNote: 'Dessert is a love language too.',
  },
  {
    prompt: 'Text all day or one long call?',
    guessPrompt: 'Does your partner prefer texts all day or one long call?',
    options: ['Texts all day', 'One long call', 'Voice notes', 'Seeing each other'],
    category: 'thisOrThat',
    kind: 'predict',
    revealNote: 'Use the kind of hello they actually like.',
  },
  {
    prompt: 'Plan the day or leave it open?',
    guessPrompt: 'Does your partner like a planned day or an open one?',
    options: ['A plan', 'Leave it open', 'A loose plan', 'Whatever you decide'],
    category: 'thisOrThat',
    kind: 'predict',
    revealNote: 'A little structure, or none, can still feel like care.',
  },

  // Love and romance
  {
    prompt: "What's your love language?",
    guessPrompt: "What's your partner's love language?",
    options: ['Words', 'Time together', 'Gifts', 'Help and touch'],
    category: 'love',
    kind: 'predict',
    revealNote: 'Try their answer once this week.',
  },
  {
    prompt: 'What makes you feel most loved?',
    guessPrompt: 'What makes your partner feel most loved?',
    options: ['Being listened to', 'A surprise', 'Everyday kindness', 'Being chosen in public'],
    category: 'love',
    kind: 'predict',
    revealNote: 'Love lands differently for each of you.',
  },
  {
    prompt: 'How do you like to be comforted?',
    guessPrompt: 'How does your partner like to be comforted?',
    options: ['Held', 'Given space, then closeness', 'Talked through it', 'Distracted gently'],
    category: 'love',
    kind: 'predict',
    revealNote: 'Ask before you assume, then remember the answer.',
  },
  {
    prompt: 'What is the most romantic ordinary thing?',
    guessPrompt: 'What does your partner find most romantic in ordinary life?',
    options: ['A note', 'Making tea', 'Walking together', 'Remembering a detail'],
    category: 'love',
    kind: 'predict',
    revealNote: 'Romance here is usually small and specific.',
  },
  {
    prompt: 'When do you miss each other most?',
    guessPrompt: 'When does your partner miss you most?',
    options: ['Mornings', 'Evenings', 'During a hard day', 'When something good happens'],
    category: 'love',
    kind: 'predict',
    revealNote: 'Send a hello at the hour they named.',
  },
  {
    prompt: 'What should a perfect date include?',
    guessPrompt: "What would your partner's perfect date include?",
    options: ['Good food', 'Somewhere new', 'No rush', 'A little dressing up'],
    category: 'love',
    kind: 'predict',
    revealNote: 'Build the next date from their answer.',
  },

  // Funny moments
  {
    prompt: "What's your weirdest habit?",
    guessPrompt: "What's your partner's weirdest habit?",
    options: ['Talking to yourself', 'A bedtime ritual', 'Saving random things', 'A food quirk'],
    category: 'funny',
    kind: 'predict',
    revealNote: 'The habit is funnier once you both admit it.',
  },
  {
    prompt: 'What always makes you laugh?',
    guessPrompt: 'What always makes your partner laugh?',
    options: ['A silly voice', 'An old story', 'A bad joke', 'Being tickled by a memory'],
    category: 'funny',
    kind: 'predict',
    revealNote: 'Use it the next time the day feels heavy.',
  },
  {
    prompt: 'What are you secretly bad at?',
    guessPrompt: 'What is your partner secretly bad at?',
    options: ['Directions', 'Waking up', 'Packing', 'Remembering names'],
    category: 'funny',
    kind: 'predict',
    revealNote: 'Tease gently. Then help.',
  },
  {
    prompt: 'What snack disappears first around you?',
    guessPrompt: 'What snack disappears first around your partner?',
    options: ['Chips', 'Chocolate', 'Fruit', 'Whatever is closest'],
    category: 'funny',
    kind: 'predict',
    revealNote: 'Buy the snack they will not share.',
  },
  {
    prompt: 'What would you do with a free unexpected hour?',
    guessPrompt: 'What would your partner do with a free unexpected hour?',
    options: ['Nap', 'Scroll', 'Go outside', 'Call you'],
    category: 'funny',
    kind: 'predict',
    revealNote: 'An hour together still counts as the good option.',
  },
  {
    prompt: 'Which chore do you avoid the longest?',
    guessPrompt: 'Which chore does your partner avoid the longest?',
    options: ['Dishes', 'Laundry', 'Email', 'Tidying'],
    category: 'funny',
    kind: 'predict',
    revealNote: 'Do that one for them once, without announcing it.',
  },

  // Future together
  {
    prompt: 'Where should you travel next?',
    guessPrompt: 'Where should you travel next?',
    options: ['Somewhere warm', 'A new city', 'Somewhere quiet', 'Back to a place you loved'],
    category: 'future',
    kind: 'shared',
    revealNote: 'If the answers differ, keep both on the list.',
  },
  {
    prompt: 'What should next year hold more of?',
    guessPrompt: 'What should next year hold more of?',
    options: ['Trips', 'Slow weekends', 'New skills', 'Time with people you love'],
    category: 'future',
    kind: 'shared',
    revealNote: 'Pick one small version of this and start it.',
  },
  {
    prompt: 'What kind of home feels right?',
    guessPrompt: 'What kind of home feels right?',
    options: ['Close to the city', 'Somewhere green', 'Near family', 'Wherever you both are'],
    category: 'future',
    kind: 'shared',
    revealNote: 'Home is a feeling you can describe out loud.',
  },
  {
    prompt: 'What tradition should you two start?',
    guessPrompt: 'What tradition should you two start?',
    options: ['A yearly trip', 'A weekly date', 'A shared breakfast', 'A letter on special days'],
    category: 'future',
    kind: 'shared',
    revealNote: 'Start the smaller tradition this month.',
  },
  {
    prompt: 'What do you want to learn together?',
    guessPrompt: 'What do you want to learn together?',
    options: ['Cooking', 'A language', 'Dancing', 'Something outdoors'],
    category: 'future',
    kind: 'shared',
    revealNote: 'Being beginners together is its own memory.',
  },
  {
    prompt: 'How do you want ordinary weeks to feel?',
    guessPrompt: 'How do you want ordinary weeks to feel?',
    options: ['Calm', 'Adventurous', 'Busy and shared', 'Soft and unhurried'],
    category: 'future',
    kind: 'shared',
    revealNote: 'Ordinary weeks are the life you are actually building.',
  },

  // Surprise
  {
    prompt: 'What is one thing you hope your partner never stops doing?',
    guessPrompt: 'What does your partner hope you never stop doing?',
    options: ['Checking in', 'Making them laugh', 'Being honest', 'Planning little surprises'],
    category: 'surprise',
    kind: 'predict',
    revealNote: 'Keep the thing they named.',
  },
  {
    prompt: 'If today needed one gentle plan, what would it be?',
    guessPrompt: 'If today needed one gentle plan, what would your partner choose?',
    options: ['A long hug', 'A favourite meal', 'A walk', 'An early night'],
    category: 'surprise',
    kind: 'predict',
    revealNote: 'You can still do it, even after the quiz.',
  },
  {
    prompt: 'What should you two celebrate next?',
    guessPrompt: 'What should you two celebrate next?',
    options: ['A small win', 'An anniversary', 'Getting through a hard week', 'Nothing fancy, just dinner'],
    category: 'surprise',
    kind: 'shared',
    revealNote: 'Celebration does not need a big reason.',
  },
  {
    prompt: 'What do you want more of from each other?',
    guessPrompt: 'What do you want more of from each other?',
    options: ['Patience', 'Play', 'Honest talks', 'Unplanned time'],
    category: 'surprise',
    kind: 'shared',
    revealNote: 'Say the true answer kindly, then listen.',
  },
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
      guess_prompt: question.guessPrompt,
      options: JSON.stringify(question.options),
      correct_index: 0,
      category: question.category,
      kind: question.kind,
      reveal_note: question.revealNote,
      created_at: now,
      updated_at: now,
    })),
  );
}
