import { getCollection } from "astro:content";
import { getImage } from "astro:assets";
import { shuffle } from "../utils/random";
import type { APIRoute } from "astro";

const imgCache = new Map<string, ReturnType<typeof getImage>>();

type PersonAPI = Awaited<ReturnType<typeof getPersonData>>;

export async function getPersonData() {
  const allPersonsCollection = await getCollection("persons");
  const allPersons = shuffle(allPersonsCollection.map((e) => e.data));

  const max = Math.min(allPersons.length, 2520);
  const people = [];

  for (let i = 0; i < allPersons.length && i < max; i++) {
    const { image, ...person } = allPersons[i];

    if (
      !image.endsWith(".png") &&
      !image.endsWith(".jpg") &&
      !image.endsWith(".jpeg") &&
      !image.endsWith(".webp")
    ) {
      continue;
    }

    let img = imgCache.get(image);
    if (!img) {
      img = getImage({
        src: image,
        width: 78,
        height: 88,
        alt: person.name,
        format: "webp",
        quality: "low",
        fit: "cover",
        position: "top",
      });
      imgCache.set(image, img);
      if (!img) continue;
    }
    people.push({ ...person, img: await img });
  }

  return people;
}

export const GET: APIRoute = async () => {
  return Response.json(await getPersonData());
};
