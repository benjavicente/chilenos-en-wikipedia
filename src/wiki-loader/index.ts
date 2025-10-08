import { defineCollection } from "astro:content";
import type { LoaderContext } from "astro/loaders";
import { fetchIdsPage, fetchDetailsForQids } from "./queries";
import { personSchema, type Person } from "./schema";
import { AMOUNT } from "../constants";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function wikidataCollection() {
  const maxEntries = AMOUNT;
  const pageSize = 100;
  const mode: "birthplace" | "citizenship" = "citizenship";
  const delayMs = 500;

  return defineCollection({
    schema: personSchema,
    loader: {
      name: "wikidata-people",
      load: async ({ meta, store, parseData, logger }: LoaderContext) => {
        const sinceModified = meta.get("lastMaxModified");
        const prevCount = store.entries().length;
        let count = prevCount;

        logger.info(
          `Loaded: ${count}, last update: ${sinceModified ?? "none"}`,
        );

        let offset = 0;
        let page = 0;

        let lastMaxModified = sinceModified || null;

        while (count < maxEntries) {
          page++;

          const ids = await fetchIdsPage({
            pageSize,
            offset,
            mode,
            sinceModified,
          });

          if (!ids || ids.length === 0) break;
          for (const it of ids) {
            if (
              it.modified &&
              (!lastMaxModified || it.modified > lastMaxModified)
            ) {
              lastMaxModified = it.modified;
            }
          }

          await sleep(delayMs);
          const rawPersons = await fetchDetailsForQids(ids.map((i) => i.qid));

          const persons = await Promise.allSettled(
            rawPersons.map((data) =>
              parseData<Person>({ id: data.wdId, data }),
            ),
          ).then((results) =>
            results
              .filter((result) => result.status === "fulfilled")
              .map((result) => result.value),
          );

          for (const p of persons) {
            store.set({ id: p.wdId, data: p, digest: p.lastModified });
          }

          offset += pageSize;

          if (lastMaxModified) {
            meta.set("lastMaxModified", lastMaxModified);
          }

          count += persons.length;
          logger.info(
            `Processed ${persons.length} up to ${lastMaxModified} last modified (${count} total)`,
          );

          if (ids.length < pageSize) break;
          await sleep(delayMs);
        }
      },
    },
  });
}
