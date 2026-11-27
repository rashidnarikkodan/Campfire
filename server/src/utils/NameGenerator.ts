const PEER_ADJECTIVES = [
  "silent", "drifting", "amber", "hollow", "mossy", "golden", "ashen", "birch",
  "calm", "cedar", "cinder", "crimson", "dusty", "ember", "fading", "gentle",
  "gilded", "iron", "jade", "kindled", "linden", "mellow", "muted", "night",
  "oak", "pine", "quiet", "russet", "smoky", "solace", "still", "stone",
  "tawny", "twilight", "warm", "wandering", "wild", "willow", "worn", "woven",
  "hushed", "lunar", "misty", "pale",
];

const PEER_NOUNS = [
  "owl", "ember", "creek", "cedar", "moth", "ash", "bark", "blaze",
  "branch", "briar", "brook", "coal", "dawn", "dell", "dew", "dusk",
  "field", "flame", "glen", "grove", "hearth", "leaf", "log", "meadow",
  "moon", "moss", "path", "pine", "reed", "ridge", "river", "root",
  "shade", "smoke", "spark", "stone", "stream", "thorn", "trail", "wind",
  "wood", "fox", "wren", "finch",
];

const ROOM_ADJECTIVES = [
  "amber", "cedar", "birch", "ember", "quiet", "golden",
  "mossy", "silent", "pine", "dusk", "misty", "warm",
];

const ROOM_NOUNS = [
  "hearth", "clearing", "grove", "campfire", "ridge",
  "brook", "dell", "shelter", "ember", "woods",
];

export class NameGenerator {
  public static generatePeerName(seed?: string): string {
    if (seed) {
      let hash = 0;
      for (let i = 0; i < seed.length; i++) {
        hash = seed.charCodeAt(i) + ((hash << 5) - hash);
      }
      const adjIndex = Math.abs(hash) % PEER_ADJECTIVES.length;
      const nounIndex = Math.abs(hash + 31) % PEER_NOUNS.length;
      return `${PEER_ADJECTIVES[adjIndex]} ${PEER_NOUNS[nounIndex]}`;
    }
    const adj = PEER_ADJECTIVES[Math.floor(Math.random() * PEER_ADJECTIVES.length)]!;
    const noun = PEER_NOUNS[Math.floor(Math.random() * PEER_NOUNS.length)]!;
    return `${adj} ${noun}`;
  }

  public static generateRoomCode(): string {
    const adj = ROOM_ADJECTIVES[Math.floor(Math.random() * ROOM_ADJECTIVES.length)]!;
    const noun = ROOM_NOUNS[Math.floor(Math.random() * ROOM_NOUNS.length)]!;
    const num = Math.floor(100 + Math.random() * 900);
    return `${adj}-${noun}-${num}`;
  }
}
