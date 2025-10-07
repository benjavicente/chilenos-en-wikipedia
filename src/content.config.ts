import { defineCollection, z } from 'astro:content';

export const persons = defineCollection({
  loader: {
    name: "persons",
    load: async () => {
      
      
    },
    schema: z.object({
      
    })
  }
})