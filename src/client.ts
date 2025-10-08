import { QueryClient } from "@tanstack/solid-query";
import { createResource } from "solid-js";
import type { PersonAPI } from "./pages/people.json";

const client = new QueryClient();

export function getPeople() {
  const [resource] = createResource(() =>
    client.fetchQuery({
      queryKey: ["people"],
      queryFn: async () => {
        const response = await fetch("/people.json");
        return (await response.json()) as PersonAPI;
      },
    }),
  );
  return resource;
}
