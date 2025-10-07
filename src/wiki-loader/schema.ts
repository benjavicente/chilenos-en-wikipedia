import { z } from "astro:content";

export const personSchema = z.object({
  wdId: z.string(),
  image: z.string(),
  wikiUrl: z.string(),
  name: z.string(),
  gender: z.string(),
  birthPlace: z.string().nullable(),
  birthPlaceCoordinates: z.string().nullable(),
  deathPlace: z.string().nullable(),
  deathPlaceCoordinates: z.string().nullable(),
  dateOfBirth: z.string().nullable(),
  dateOfDeath: z.string().nullable(),
  occupations: z.string().nullable(),
  education: z.string().nullable(),
  positionsHeld: z.string().nullable(),
  lastModified: z.string(),
});

export type Person = z.infer<typeof personSchema>;
