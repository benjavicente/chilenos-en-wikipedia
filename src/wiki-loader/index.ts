import type { LoaderContext } from "astro/loaders";
import { fetchIdsPage, fetchDetailsForQids } from "./queries";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function wikidataLoader() {
  const pageSize = 100;
  const maxPages = 100;
  const mode: "birthplace" | "citizenship" = "birthplace";
  const delayMs = 1000;

  return {
    name: "wikidata-people",
    load: async ({ meta, store, parseData }: LoaderContext) => {
      const saved = meta.get("lastMaxModified");

      const sinceModified = process.env.WIKIDATA_SINCE || saved || null;
      let offset = 0;
      let page = 0;
      let lastMaxModified = sinceModified || null;
      while (page < maxPages) {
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

        const persons = await Promise.all(
          rawPersons.map((data) => parseData({ id: data.wdId, data })),
        );

        for (const p of persons) {
          store.set({ id: p.wdId, data: p });
        }

        offset += pageSize;
        if (ids.length < pageSize) break;
        await sleep(delayMs);
      }

      if (lastMaxModified) {
        meta.set("lastMaxModified", lastMaxModified);
      }
    },
  };
}
