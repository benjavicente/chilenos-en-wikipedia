import { z } from "astro:content";

export const personSchema = z.object({
  person: z.string().nullable(),
  wdId: z.string().nullable(),
  image: z.string().nullable(),
  gender: z.string().nullable(),
  birthPlace: z.string().nullable(),
  birthPlaceCoordinates: z.string().nullable(),
  deathPlace: z.string().nullable(),
  deathPlaceCoordinates: z.string().nullable(),
  dateOfBirth: z.string().nullable(),
  dateOfDeath: z.string().nullable(),
  occupations: z.string().nullable(),
  education: z.string().nullable(),
  positionsHeld: z.string().nullable(),
  lastModified: z.string().nullable(),
});

export type Person = z.infer<typeof personSchema>;
