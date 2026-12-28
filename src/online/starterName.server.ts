// The name a new player starts with, until they pick one: a mood, a flavour and a creature, "Grumpy Turbo Badger".
// Sixty of each. Words are at most 7 letters, so any three fit the 24 a name may have, and every combination passes
// the name filter (names.server.ts): check both when changing a list.
const MOODS = `
  Grumpy Sleepy Wobbly Sneaky Fancy Dizzy Jolly Cranky Bouncy Giggly
  Clumsy Fluffy Cosmic Soggy Spicy Rusty Zesty Quirky Nervous Cheeky
  Dapper Funky Groovy Jazzy Snazzy Peppy Perky Plucky Mighty Humble
  Gentle Sassy Moody Dreamy Sparkly Bubbly Crispy Toasty Frosty Breezy
  Stormy Dusty Muddy Squeaky Wiggly Jumpy Daring Lucky Brave Silly
  Goofy Loopy Wacky Zany Witty Smug Polite Curious Hungry Regal`;
const FLAVOURS = `
  Turbo Waffle Pickle Noodle Disco Pancake Banana Cheese Mustard Pretzel
  Muffin Biscuit Toffee Pudding Taco Nacho Ramen Burrito Popcorn Crumpet
  Turnip Radish Cabbage Potato Carrot Mango Coconut Peanut Walnut Pepper
  Ketchup Gravy Butter Syrup Jelly Marble Velvet Rocket Laser Thunder
  Gravel Asphalt Traffic Tractor Scooter Trolley Bumper Pixel Robot Ninja
  Pirate Wizard Viking Karaoke Bongo Banjo Kazoo Tuba Pajama Slipper`;
const CREATURES = `
  Badger Otter Llama Penguin Walrus Hamster Wombat Lobster Pigeon Ferret
  Gecko Moose Yak Alpaca Narwhal Echidna Puffin Panda Koala Sloth
  Raccoon Buffalo Toad Newt Lemur Meerkat Ostrich Pelican Toucan Parrot
  Sparrow Goose Duck Turtle Iguana Lizard Dragon Unicorn Yeti Kraken
  Goblin Gnome Troll Squid Octopus Shrimp Crab Haddock Herring Salmon
  Weasel Marmot Bison Donkey Camel Panther Mole Hippo Quokka Axolotl`;

const list = (words: string): string[] => words.trim().split(/\s+/);
export const STARTER_WORDS = [MOODS, FLAVOURS, CREATURES].map(list);

export const starterName = (): string => STARTER_WORDS.map((words) => words[Math.floor(Math.random() * words.length)]).join(' ');
