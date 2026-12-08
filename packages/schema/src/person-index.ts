import { personKey } from "./identity.js";
import { coversSeason } from "./person.js";
import type { Person } from "./person.js";

/**
 * Slår opp hvilken personfil et navn i en kamp hører til.
 *
 * ## Hvorfor sesongen er med
 *
 * Et navn alene sier ikke hvem det er når to personer har det. Sigurd Tafjord i
 * 1957 og Sigurd Tafjord i 2016 er to, og det er sesongen som skiller dem. Før
 * dette ble oppslaget gjort på navnenøkkelen alene, på fire steder: i SQL-viewene,
 * i nettsidene, i debutrapporten og i dublettrapporten. Én regel på ett sted er
 * det som hindrer at de fire svarer forskjellig.
 *
 * Valideringen sørger for at høyst én fil dekker et navn i en gitt sesong.
 */
export interface PersonIndex {
  /** Personen navnet hører til i sesongen, eller ingen. */
  find(name: string, season: number): Person | undefined;
  /** Om noen fil bærer navnet, uansett sesong. */
  declared(name: string): boolean;
}

export function personIndex(people: Person[]): PersonIndex {
  const byKey = new Map<string, Person[]>();
  for (const person of people) {
    for (const written of [person.name, ...person.names]) {
      const key = personKey(written);
      const owners = byKey.get(key) ?? [];
      if (!owners.includes(person)) owners.push(person);
      byKey.set(key, owners);
    }
  }
  return {
    find: (name, season) => byKey.get(personKey(name))?.find((person) => coversSeason(person, season)),
    declared: (name) => byKey.has(personKey(name)),
  };
}
