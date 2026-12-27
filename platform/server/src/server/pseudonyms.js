// Names for students, whose real ones the server never learns. Only animals nobody minds being.
import { randomInt } from "node:crypto";

const ANIMALS = {
  en: "Badger Beaver Bison Butterfly Buzzard Camel Cheetah Crane Cricket Deer Dolphin Dragonfly Eagle Falcon Finch Firefly Flamingo Fox Gazelle Gecko Giraffe Hamster Hare Hedgehog Heron Jaguar Kingfisher Koala Ladybird Lemur Leopard Lion Lynx Marten Otter Owl Panda Panther Parrot Penguin Puffin Puma Raccoon Raven Robin Salmon Seahorse Seal Sparrow Squirrel Starfish Stork Swan Tiger Toucan Turtle Wolf Woodpecker Zebra",
  de: "Adler Biber Bison Buntspecht Bussard Dachs Delfin Eichhorn Eisvogel Elch Eule Falke Feldhase Fink Flamingo Fuchs Gazelle Gecko Gepard Giraffe Grille Hamster Hirsch Igel Jaguar Kamel Koala Kolibri Kranich Lachs Lemur Leopard Libelle Luchs Marder Meise Otter Panda Panther Papagei Pinguin Puma Rabe Reh Reiher Robbe Schwan Seehund Seepferd Seestern Spatz Storch Tiger Tukan Uhu Waschbär Wolf Zebra Zeisig",
};
for (const l in ANIMALS) ANIMALS[l] = ANIMALS[l].split(" ");

/** "Otter 482": says nothing about the person. */
export function newPseudonym(isFree, language) {
  const list = ANIMALS[language === "de" ? "de" : "en"];
  for (let i = 0; ; i++) {
    const name = `${list[randomInt(list.length)]} ${i < 50 ? randomInt(100, 1000) : randomInt(1000, 1000000)}`;
    if (isFree(name)) return name;
  }
}
