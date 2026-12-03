// 2,500+ human, personal icebreaker questions — zero AI, zero bloated JSON payload.
// Combines curated standalone questions with natural grammatical templates so every
// question reads cleanly and teams rarely see a repeat.

const STANDALONE_QUESTIONS: string[] = [
  'What is a small thing that always makes your day better?',
  'If you could live anywhere in the world for a year, where would you go?',
  'What is the best meal you have ever had?',
  'What hobby or skill would you love to pick up if you had unlimited time?',
  'What is a movie, show, or book you could revisit endlessly?',
  'What is the most memorable trip or adventure you have been on?',
  'If you could have dinner with anyone (past or present), who would it be?',
  'What is a weird or useless talent you secretly have?',
  'Are you more of an early bird or a night owl, and why?',
  'What song is guaranteed to put you in a good mood?',
  'What was your dream job when you were a kid?',
  'If you could instantly master any musical instrument, which one would you pick?',
  'What is the best piece of advice someone has ever given you?',
  'Coffee, tea, or something else — what is your go-to comfort drink?',
  'What is something on your bucket list you have not done yet?',
  'If you had a completely free day with zero obligations, how would you spend it?',
  'What is the funniest thing that has happened to you recently?',
  'If you could teleport anywhere for lunch today, where are you going?',
  'What is a skill you learned the hard way?',
  'What was the first concert, show, or live event you ever attended?',
  'If you could relive one day of your life just to enjoy it again, which day?',
  'What is a food you hated as a kid but love now?',
  'What is a food everyone loves that you just do not get?',
  'If you had to eat only one cuisine for the rest of your life, which one?',
  'What is the most spontaneous thing you have ever done?',
  'If you could speak any language fluently overnight, which one?',
  'What is a place you visited that completely exceeded your expectations?',
  'What is a tiny hill you are willing to die on?',
  'What is the best gift you have ever received?',
  'What is the best gift you have ever given someone?',
  'If you could be a fly on the wall at any moment in history, when and where?',
  'What is something you recently changed your mind about?',
  'What is the most useful thing you own that cost less than $20?',
  'If you could design your dream house, what is one ridiculous room it must have?',
  'What is a childhood game or toy you still remember fondly?',
  'What is the weirdest job you have ever had (or would love to try for a day)?',
  'If you had a personal theme song that played when you walked into a room, what would it be?',
  'What is a fictional world you would actually want to live in?',
  'What is a fictional world you would never want to live in?',
  'What is the best book you have read in the last couple of years?',
  'Do you prefer mountains, beaches, cities, or countryside for a getaway?',
  'What is your go-to karaoke song (even if you only sing it in the shower)?',
  'What is a trend you were way too late to discover?',
  'What is a skill from your childhood you wish you had kept up?',
  'If you could witness any future event, what would you want to see?',
  'What is the strangest thing you have ever eaten?',
  'What is one thing on your desk or near you right now that has a story?',
  'If you could trade lives with any fictional character for a week, who?',
  'What is a movie that made you laugh way harder than expected?',
  'What is something you are weirdly competitive about?',
  'What is the earliest memory you can clearly recall?',
  'If you had to start a podcast tomorrow, what would it be about?',
  'What is a simple pleasure that never gets old?',
  'What is the longest you have ever stayed awake, and why?',
  'If you could instantly become an Olympic-level athlete in one sport, which one?',
  'What is the best concert, festival, or live performance you have seen?',
  'What is a habit you picked up that genuinely improved your life?',
  'If you could only keep three apps on your phone, which three stay?',
  'What is a smell that instantly brings back a strong memory?',
  'What is a compliment you received years ago that you still remember?',
  'If you had to teach a 1-hour class on something non-work-related, what is the topic?',
  'What is a city you have never been to that you really want to explore?',
  'What is your favorite way to unwind after a long week?',
  'If you could have any animal (real or mythical) as a friendly pet, what would it be?',
  'What is a movie or show everyone told you to watch that you still have not seen?',
  'What is the most interesting rabbit hole you fell down recently?',
  'If you won a small lottery — just enough to take a 6-month sabbatical — what would you do?',
  'What is your favorite season of the year and what makes it special?',
  'What is a recipe or dish you are genuinely proud of making?',
  'If you could erase one movie or game from your memory to experience it fresh, which one?',
  'What is a piece of technology you still find genuinely magical?',
  'What is a board game or card game that always gets intense with your friends or family?',
  'If you could time-travel to any decade for the music and fashion, which one?',
  'What is something you used to be terrible at that you are good at now?',
  'What is a small act of kindness from a stranger you still think about?',
  'What is your favorite holiday or local tradition?',
  'If you could spend a weekend learning directly from any master craftsperson, what craft?',
  'What is the best road trip or train ride you have ever taken?',
  'What is a sound you find weirdly relaxing?',
  'What is a sound that instantly drives you crazy?',
  'If you opened a small café or shop, what would you call it and what would it sell?',
  'What is a photo on your phone that always makes you smile?',
  'What is something you are looking forward to in the next few months?',
  'What is the most memorable teacher or mentor you ever had?',
  'If you could invent a new holiday, what would we celebrate?',
  'What is a superpower that sounds boring on paper but would be awesome in real life?',
  'What is the best outdoor spot near where you live?',
  'What is a movie quote you use way too often in daily life?',
  'If you could teleport to any museum, stadium, or landmark right now, where?',
  'What is something you collect (intentionally or accidentally)?',
  'What is the best breakfast you can imagine?',
  'What is a subject in school you hated back then but find fascinating now?',
  'If you could give your 18-year-old self a 5-word note, what would it say?',
  'What is a weird food combination you swear actually tastes good?',
  'What is the most impressive thing you have ever built, cooked, or fixed yourself?',
  'What is a neighborhood, park, or street anywhere in the world you love walking through?',
  'If you had to live without one of these for a month — music, coffee/tea, or movies — which goes?',
  'What is a fun fact you love pulling out in conversations?',
  'What is something you did as a kid that would make you laugh now?',
  'If you could host a dinner party with three friends from different chapters of your life, what are you cooking?',
];

// Pattern 1: "What is your favorite <subject>?" (40 × 12 stems = 480)
const FAVORITE_STEMS = [
  'What is your all-time favorite',
  'What is an underrated',
  'What is the most memorable',
  'What is a nostalgic',
  'What is your go-to',
  'What is a guilty-pleasure',
  'What is a surprising',
  'What is the best',
  'What is a classic',
  'What is a childhood',
  'What is a weekend',
  'What is a late-night',
];

const FAVORITE_SUBJECTS = [
  'comfort food',
  'street food or snack',
  'breakfast dish',
  'dessert or sweet treat',
  'home-cooked meal',
  'drink to order at a café',
  'movie to rewatch on a rainy day',
  'TV series you binged way too fast',
  'animated movie or show',
  'documentary you learned a lot from',
  'album you can listen to front-to-back',
  'song to play on a road trip',
  'podcast or YouTube channel',
  'book you recommend to everyone',
  'video game or arcade game',
  'board game or party game',
  'outdoor activity',
  'way to spend a Sunday morning',
  'place to take out-of-town visitors',
  'day trip or getaway spot',
  'local restaurant or food stall',
  'season-specific tradition',
  'holiday memory',
  'sport to watch or play',
  'piece of clothing or pair of shoes',
  'kitchen gadget or everyday tool',
  'smell or scent',
  'ambient sound or background noise',
  'time of day',
  'weather to walk outside in',
  'animal at the zoo or in the wild',
  'plant, flower, or tree',
  'art style or museum exhibit',
  'historical era to read about',
  'myth, legend, or folklore story',
  'comedy special or comedian',
  'fictional sidekick or villain',
  'quote or proverb',
  'word in any language',
  'ritual that helps you recharge',
];

// Pattern 2: "If you could <action> <target>, what/where would it be?" (12 × 36 = 432)
const IMAGINE_STEMS = [
  'If you could spend a whole month exploring',
  'If you could master in a single afternoon',
  'If you could experience again for the very first time',
  'If you could invite your friends to join you for',
  'If you had a magic pass for unlimited',
  'If you had to give a 5-minute passionate talk about',
  'If you could write a short guide for beginners on',
  'If you could share one strong opinion about',
  'If you could swap stories over coffee about',
  'If you could teleport right now to enjoy',
  'If you could design your ideal version of',
  'If you could ask an expert one burning question about',
];

const IMAGINE_TOPICS = [
  'cooking a new cuisine from scratch',
  'living in a completely different climate',
  'learning a traditional craft by hand',
  'traveling by train across a continent',
  'stargazing in the middle of nowhere',
  'exploring hidden street-food markets',
  'building something out of wood or clay',
  'playing a musical instrument on stage',
  'diving or snorkeling in clear water',
  'hiking a famous mountain trail',
  'photographing a city at sunrise',
  'running a tiny neighborhood bookshop',
  'baking bread or pastries from scratch',
  'growing your own herbs and vegetables',
  'restoring a vintage item or bike',
  'attending a world-famous festival',
  'watching a major live sports final',
  'seeing a legendary band or orchestra live',
  'learning a new style of dancing',
  'painting, sketching, or illustrating',
  'solving a real-world mystery',
  'exploring ancient ruins and temples',
  'sailing across an island chain',
  'camping under the northern lights',
  'trying extreme or unusual sports',
  'creating your own board game',
  'directing a short indie film',
  'curating the ultimate playlist',
  'hosting a themed dinner night',
  'designing a cozy reading corner',
  'visiting every national park',
  'learning magic tricks or sleight of hand',
  'speaking another language like a local',
  'volunteering for a cause you care about',
  'unplugging completely in a cabin',
  'making your own coffee or tea blend',
];

// Pattern 3: "Would you rather <A> or <B>?" (pairs: 120 handcrafted + 20×15 = 420)
const WYR_A = [
  'always have perfect weather wherever you go',
  'be able to teleport anywhere once a day',
  'never need to sleep and always feel rested',
  'speak every human language fluently',
  'play every musical instrument effortlessly',
  'have a personal chef for every meal',
  'live in a cozy cabin in the mountains',
  'live in a glass house right on the beach',
  'travel 100 years into the past for a week',
  'travel 100 years into the future for a week',
  'always find the best seat on every flight and train',
  'never hit a red light or traffic jam again',
  'remember every book you ever read word-for-word',
  'be able to talk to dogs and cats',
  'instantly cook any recipe at Michelin-star level',
  'have unlimited free flights anywhere in the world',
  'always know the exact best movie to watch',
  'only ever experience crisp autumn weather',
  'only ever experience warm summer evenings',
  'have an extra 2 hours added to every weekend day',
];

const WYR_B = [
  'always know what the weather will be a week early',
  'be able to pause time for 15 minutes a day',
  'fall asleep in 30 seconds whenever you want',
  'understand what every animal is thinking',
  'be an effortless world-class dancer',
  'have someone handle all your errands forever',
  'live in a penthouse in the heart of Tokyo or Paris',
  'live on a sailboat traveling between islands',
  'have dinner with any historical figure',
  'watch one movie from 50 years in the future',
  'always get free upgrades at every hotel',
  'have a 5-minute walk to everywhere you need to go',
  'be able to re-watch your favorite movies as if brand new',
  'be able to breathe underwater like a fish',
  'never have to wash a single dish again',
  'have a secret treehouse hideaway in any city you visit',
  'always pick the best dish on any restaurant menu',
  'have a fireplace that magically lights on command',
  'have a hammock with the world’s best ocean breeze',
  'get one surprise three-day weekend every single month',
];

// Pattern 4: Personal reflection & story starters (18 × 30 = 540)
const STORY_PREFIXES = [
  'Tell us about a time you felt genuinely surprised by',
  'What is a funny story you have involving',
  'What is one thing most people do not know about your relationship with',
  'How has your taste changed over the years when it comes to',
  'What is a small detail you always notice about',
  'What is a memory from growing up that involves',
  'What is something you recently discovered about',
  'What is a harmless hot take you hold about',
  'If you had to rate your enthusiasm from 1 to 10, how do you feel about',
  'What is the best recommendation you could give someone for',
  'What is a mistake you once made (and laughed about later) with',
  'Who in your life introduced you to your favorite',
  'What is one rule you always follow when it comes to',
  'What is something you could talk about for an hour regarding',
  'What is the first thing that comes to mind when you hear',
  'What is a tiny luxury you love splurging on for',
  'What is a tradition you would love to start around',
  'What is something you wish more people appreciated about',
];

const STORY_SUBJECTS = [
  'morning routines',
  'weekend breakfasts',
  'airport and travel habits',
  'making coffee or tea',
  'spicy food',
  'cooking without a recipe',
  'grocery shopping',
  'rainy afternoons',
  'road trips',
  'packing for a vacation',
  'staying up too late',
  'napping in the afternoon',
  'listening to music while working',
  'discovering new restaurants',
  'watching movies in a theater',
  'reading physical books vs e-books',
  'taking photos on trips',
  'learning something completely new',
  'DIY projects around the house',
  'keeping houseplants alive',
  'pets and animals',
  'family holiday dinners',
  'birthday celebrations',
  'gift giving',
  'board game nights',
  'outdoor picnics',
  'public transit adventures',
  'thrift stores and flea markets',
  'street art and local architecture',
  'unplugging from screens for a weekend',
];

// Pattern 5: "What is the <superlative> <thing> you have ever <verb>?" (12 × 32 = 384)
const SUPERLATIVES = [
  'most unexpected',
  'funniest',
  'most memorable',
  'coziest',
  'most adventurous',
  'weirdest',
  'most rewarding',
  'most relaxing',
  'most chaotic',
  'sweetest',
  'most impressive',
  'most random',
];

const EXPERIENCES = [
  'meal you have ever shared with someone',
  'place you have ever fallen asleep',
  'sunrise or sunset you have ever watched',
  'souvenir you have ever brought home',
  'concert or show you have ever been to',
  'conversation you have ever had with a stranger',
  'weather moment you have ever been caught in',
  'dish you have ever tried on vacation',
  'gift you have ever wrapped or received',
  'detour you have ever taken on a trip',
  'thing you have ever learned from a YouTube video',
  'compliment you have ever received',
  'animal encounter you have ever had',
  'birthday memory you have',
  'weekend getaway you have ever taken',
  'kitchen experiment you have ever tried',
  'movie theater experience you have ever had',
  'bookshop or café you have ever stumbled into',
  'game night moment you still remember',
  'new skill you have ever tried for a day',
  'road trip stop you have ever made',
  'local festival or street fair you have visited',
  'hike or walk you have ever finished',
  'late-night snack you have ever invented',
  'thing you have ever found at a market',
  'song discovery you have ever made',
  'photo you have ever taken on a trip',
  'sports or playground moment from childhood',
  'creative project you have ever started',
  'day off you have ever spent doing nothing',
  'tradition you have ever been part of',
  'surprise someone has ever planned for you',
];

// Pattern 6: Quick-fire "Pick one & explain" (14 × 24 = 336)
const PICK_ONE_INTROS = [
  'Quick pick — which one wins for you:',
  'No overthinking — which do you choose:',
  'Settle the debate once and for all:',
  'If you had to pick just one forever:',
  'Be honest — which side are you on:',
  'On a cozy weekend, which wins:',
  'When traveling, which do you prefer:',
  'If someone treats you today, pick one:',
  'Your instant instinct — which one:',
  'Which feels more like your personality:',
  'If you could only keep one:',
  'Which brings you more joy:',
  'Between these two, what is your pick:',
  'Cast your vote:',
];

const PICK_ONE_PAIRS = [
  'sweet breakfast or savory breakfast',
  'window seat or aisle seat',
  'mountains or ocean',
  'sunrise or sunset',
  'coffee or tea',
  'books or podcasts',
  'cooking at home or trying a new restaurant',
  'dogs or cats',
  'winter sweaters or summer t-shirts',
  'planned itinerary or winging it on vacation',
  'comedy or thriller',
  'board games or video games',
  'city break or nature retreat',
  'early morning quiet or late night quiet',
  'handwritten notes or voice memos',
  'crispy snacks or soft desserts',
  'live music or studio headphones',
  'rainy day indoors or sunny day outside',
  'minimalist desk or cozy cluttered desk',
  'road trip by car or scenic train ride',
  'ice cream in a cone or in a cup',
  'spicy food or mild comfort food',
  'museums or street markets',
  'hosting friends or being the guest',
];

let cachedQuestions: string[] | null = null;

function buildAllQuestions(): string[] {
  if (cachedQuestions) return cachedQuestions;

  const set = new Set<string>(STANDALONE_QUESTIONS);

  for (const stem of FAVORITE_STEMS) {
    for (const subj of FAVORITE_SUBJECTS) {
      set.add(`${stem} ${subj}?`);
    }
  }

  for (const stem of IMAGINE_STEMS) {
    for (const topic of IMAGINE_TOPICS) {
      set.add(`${stem} ${topic}, what would you pick?`);
    }
  }

  for (let i = 0; i < WYR_A.length; i++) {
    for (let j = 0; j < WYR_B.length; j++) {
      if (i === j) continue;
      set.add(`Would you rather ${WYR_A[i]} or ${WYR_B[j]}?`);
    }
  }

  for (const prefix of STORY_PREFIXES) {
    for (const subj of STORY_SUBJECTS) {
      set.add(`${prefix} ${subj}?`);
    }
  }

  for (const sup of SUPERLATIVES) {
    for (const exp of EXPERIENCES) {
      set.add(`What is the ${sup} ${exp}?`);
    }
  }

  for (const intro of PICK_ONE_INTROS) {
    for (const pair of PICK_ONE_PAIRS) {
      set.add(`${intro} ${pair}?`);
    }
  }

  cachedQuestions = Array.from(set);
  return cachedQuestions;
}

export function getAllIcebreakerQuestions(): string[] {
  return buildAllQuestions();
}

export const ICEBREAKER_QUESTION_COUNT = buildAllQuestions().length;

export function getRandomIcebreakerQuestion(exclude?: string): string {
  const all = buildAllQuestions();
  if (all.length === 0) return 'What is something fun about you that the team might not know?';
  if (all.length === 1) return all[0];

  let next = all[Math.floor(Math.random() * all.length)];
  for (let tries = 0; tries < 5 && next === exclude; tries++) {
    next = all[Math.floor(Math.random() * all.length)];
  }
  return next;
}
