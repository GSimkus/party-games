import { SpectrumCard } from '../../types/spectrum';

export const DEFAULT_SPECTRUM_CARDS: SpectrumCard[] = [
  // Classic Direct Opposites
  { id: '1', left: 'Plain', right: 'Fancy', category: 'General' },
  { id: '2', left: 'Cheap', right: 'Expensive', category: 'General' },
  { id: '3', left: 'Safe', right: 'Dangerous', category: 'General' },
  { id: '4', left: 'Quiet', right: 'Loud', category: 'Sensory' },
  { id: '5', left: 'Cold', right: 'Hot', category: 'Sensory' },
  { id: '6', left: 'Soft', right: 'Hard', category: 'Sensory' },
  { id: '7', left: 'Rough', right: 'Smooth', category: 'Sensory' },
  { id: '8', left: 'Legal', right: 'Illegal', category: 'Ethics' },
  { id: '9', left: 'Forgivable', right: 'Unforgivable', category: 'Ethics' },
  { id: '10', left: 'Trashy', right: 'Classy', category: 'Culture' },
  { id: '11', left: 'Useless', right: 'Invaluable', category: 'General' },
  { id: '12', left: 'Fragile', right: 'Indestructible', category: 'Objects' },
  { id: '13', left: 'Temporary', right: 'Permanent', category: 'General' },
  { id: '14', left: 'Boring', right: 'Thrilling', category: 'Feelings' },
  { id: '15', left: 'Underrated', right: 'Overrated', category: 'Culture' },
  { id: '16', left: 'Good habit', right: 'Bad habit', category: 'Life' },
  { id: '17', left: 'Harmless', right: 'Fatal', category: 'Danger' },
  { id: '18', left: 'Casual', right: 'Formal', category: 'Style' },
  { id: '19', left: 'Trivial', right: 'Important', category: 'General' },
  { id: '20', left: 'Low calorie', right: 'High calorie', category: 'Food' },

  // Authentic Wavelength Non-Antonym & Color Spectrums
  { id: '21', left: 'Blue', right: 'Green', category: 'Colors' },
  { id: '22', left: 'Red', right: 'Orange', category: 'Colors' },
  { id: '23', left: 'Yellow', right: 'Green', category: 'Colors' },
  { id: '24', left: 'Purple', right: 'Pink', category: 'Colors' },
  { id: '25', left: 'Kid food', right: 'Adult food', category: 'Food' },
  { id: '26', left: 'Old-fashioned', right: 'Futuristic', category: 'Time' },
  { id: '27', left: 'Cat person', right: 'Dog person', category: 'Social' },
  { id: '28', left: 'Science', right: 'Magic', category: 'Concepts' },
  { id: '29', left: 'Snack', right: 'Meal', category: 'Food' },
  { id: '30', left: 'Geek', right: 'Jock', category: 'Social' },
  { id: '31', left: 'Comedy', right: 'Drama', category: 'Media' },
  { id: '32', left: 'Coffee', right: 'Tea', category: 'Beverage' },
  { id: '33', left: 'Introvert', right: 'Extrovert', category: 'Personality' },
  { id: '34', left: 'Morning', right: 'Night', category: 'Daily Life' },
  { id: '35', left: 'Skill', right: 'Luck', category: 'Games' },
  { id: '36', left: 'Hero', right: 'Villain', category: 'Tropes' },
  { id: '37', left: 'Sweet', right: 'Salty', category: 'Taste' },
  { id: '38', left: 'Spicy', right: 'Mild', category: 'Taste' },
  { id: '39', left: 'Work', right: 'Play', category: 'Lifestyle' },
  { id: '40', left: 'Art', right: 'Craft', category: 'Culture' },

  // Food & Drink
  { id: '41', left: 'Bland', right: 'Flavorful', category: 'Food' },
  { id: '42', left: 'Junk food', right: 'Healthy food', category: 'Food' },
  { id: '43', left: 'Tastes bad hot', right: 'Tastes good hot', category: 'Food' },
  { id: '44', left: 'Messy food', right: 'Neat food', category: 'Food' },
  { id: '45', left: 'Light snack', right: 'Heavy feast', category: 'Food' },
  { id: '46', left: 'Breakfast', right: 'Dinner', category: 'Food' },
  { id: '47', left: 'Street food', right: 'Fine dining', category: 'Food' },
  { id: '48', left: 'Sweet tooth', right: 'Savory tooth', category: 'Food' },

  // Culture & Media
  { id: '49', left: 'Trash movie', right: 'Masterpiece', category: 'Movies' },
  { id: '50', left: 'Book', right: 'Movie', category: 'Media' },
  { id: '51', left: 'Mainstream', right: 'Niche', category: 'Culture' },
  { id: '52', left: 'Calming music', right: 'High energy music', category: 'Music' },
  { id: '53', left: 'Dark humor', right: 'Clean humor', category: 'Humor' },
  { id: '54', left: 'Guilty pleasure', right: 'Proud favorite', category: 'Culture' },
  { id: '55', left: 'Fantasy', right: 'Sci-Fi', category: 'Genre' },
  { id: '56', left: 'Historical', right: 'Modern', category: 'Time' },

  // Social & Human Nature
  { id: '57', left: 'Selfish', right: 'Selfless', category: 'Ethics' },
  { id: '58', left: 'Tactful', right: 'Blunt', category: 'Social' },
  { id: '59', left: 'Wise', right: 'Foolish', category: 'Wisdom' },
  { id: '60', left: 'Friend', right: 'Enemy', category: 'Social' },
  { id: '61', left: 'Childish', right: 'Mature', category: 'Personality' },
  { id: '62', left: 'Calm', right: 'Chaotic', category: 'Vibes' },
  { id: '63', left: 'Nature', right: 'Nurture', category: 'Philosophy' },
  { id: '64', left: 'Optimist', right: 'Pessimist', category: 'Mindset' },
  { id: '65', left: 'Tired', right: 'Wired', category: 'State' },

  // Daily Life & Things
  { id: '66', left: 'Easy chore', right: 'Hard chore', category: 'Daily Life' },
  { id: '67', left: 'Essential tool', right: 'Useless gadget', category: 'Tools' },
  { id: '68', left: 'Good smell', right: 'Bad smell', category: 'Sensory' },
  { id: '69', left: 'Clean', right: 'Dirty', category: 'General' },
  { id: '70', left: 'Small city', right: 'Megacity', category: 'Places' },
  { id: '71', left: 'Tropical', right: 'Arctic', category: 'Climate' },
  { id: '72', left: 'Slow', right: 'Fast', category: 'General' },
  { id: '73', left: 'Light weight', right: 'Heavy weight', category: 'Physical' },
  { id: '74', left: 'Dull', right: 'Sharp', category: 'Physical' },
  { id: '75', left: 'Dry', right: 'Wet', category: 'Physical' },
  { id: '76', left: 'Weak superpower', right: 'Overpowered superpower', category: 'Fantasy' },
  { id: '77', left: 'Cute animal', right: 'Scary animal', category: 'Animals' },
  { id: '78', left: 'Dog pet', right: 'Exotic pet', category: 'Animals' },
  { id: '79', left: 'Good advice', right: 'Bad advice', category: 'Life' },
  { id: '80', left: 'Local secret', right: 'Tourist trap', category: 'Travel' }
];

export function getRandomCard(excludedIds: string[] = []): SpectrumCard {
  const available = DEFAULT_SPECTRUM_CARDS.filter(c => !excludedIds.includes(c.id));
  const pool = available.length > 0 ? available : DEFAULT_SPECTRUM_CARDS;
  const index = Math.floor(Math.random() * pool.length);
  return pool[index];
}
