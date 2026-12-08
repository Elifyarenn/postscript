/**
 * The website's category pictures (panel/src/lib/site.ts, D-122), matched to a
 * writing area or community by name the same way the site does, so a category
 * shows the same photo in the app. The pictures ship inside the bundle, so an
 * over-the-air update carries them too.
 */
// require() of a bundled image yields an asset number
type ImageSourcePropType = number;

type Key = "art" | "science" | "psychology" | "lifestyle" | "pop" | "books" | "thought" | "feminism" | "history" | "author" | "gossip";

const IMAGES: Record<Key, ImageSourcePropType> = {
  art: require("../../assets/categories/art.webp"),
  science: require("../../assets/categories/science.webp"),
  psychology: require("../../assets/categories/psychology.webp"),
  lifestyle: require("../../assets/categories/lifestyle.webp"),
  pop: require("../../assets/categories/pop.webp"),
  books: require("../../assets/categories/books.webp"),
  thought: require("../../assets/categories/thought.webp"),
  feminism: require("../../assets/categories/feminism.webp"),
  history: require("../../assets/categories/history.webp"),
  author: require("../../assets/categories/author.webp"),
  gossip: require("../../assets/categories/gossip.webp"),
};

const ORDER: Key[] = ["art", "science", "psychology", "lifestyle", "pop", "books", "thought", "feminism", "history", "author", "gossip"];

// Same words, same order as the site: the first match wins
const KEYWORDS: [Key, string[]][] = [
  ["art", ["sanat", "edebiyat", "şiir", "öykü", "literature"]],
  ["science", ["bilim", "teknoloji", "science", "technology"]],
  ["psychology", ["psikoloji", "ilişki", "psychology", "relationship"]],
  ["lifestyle", ["yaşam", "moda", "stil", "lifestyle", "fashion"]],
  ["books", ["film", "dizi", "kitap", "sinema", "series", "book", "movie"]],
  ["pop", ["pop", "kültür", "müzik", "culture", "music"]],
  ["thought", ["sosyoloji", "düşünce", "felsefe", "sociology", "thought", "philosophy"]],
  ["feminism", ["sosyal", "feminizm", "kadın", "social", "feminism"]],
  ["history", ["tarih", "dünya", "history", "world"]],
  ["author", ["yazar", "köşe", "author"]],
  ["gossip", ["eğlence", "dedikodu", "magazin", "entertainment", "gossip"]],
];

export function categoryArtKey(name: string, index: number): Key {
  // Turkish lower case turns an English capital I into a dotless ı, which no keyword has
  const lowered = name.toLocaleLowerCase("tr").replaceAll("ı", "i");
  for (const [key, words] of KEYWORDS) {
    if (words.some((word) => lowered.includes(word))) return key;
  }
  return ORDER[Math.abs(index) % ORDER.length] ?? "art";
}

export function categoryArt(name: string, index: number): ImageSourcePropType {
  return IMAGES[categoryArtKey(name, index)];
}
