/**
 * wikidata_sync.js
 *
 * Node 18+ or Bun compatible (uses global fetch).
 *
 * Usage example at bottom. Configure pageSize, mode ('birthplace'|'citizenship'),
 * sinceModified (ISO string), and maxPages to control run.
 *
 * This script:
 *  - fetches pages of person QIDs quickly (no GROUP BY, no labels)
 *  - for each page, fetches aggregated details for that batch using VALUES + GROUP_CONCAT + SERVICE wikibase:label
 *  - writes results per-page to JSON
 *
 * Notes:
 *  - Be kind with rate limits. Query.wikidata.org is public; don't hammer it.
 *  - If you expect many pages, persist `lastModified` to run incremental syncs.
 */

import fs from "fs/promises";

// Endpoint and headers
const SPARQL_ENDPOINT = "https://query.wikidata.org/sparql";
const DEFAULT_HEADERS = {
  Accept: "application/sparql-results+json",
  // Set a clear User-Agent per Wikidata guidelines. Replace with your contact if you want.
  "User-Agent": "WikidataSyncBot/1.0 (example@domain.invalid) Node/Bun",
};

// Helper: run SPARQL query and return JSON result
async function runSparql(query) {
  const res = await fetch(
    SPARQL_ENDPOINT + "?query=" + encodeURIComponent(query),
    {
      headers: DEFAULT_HEADERS,
    },
  );
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(
      `SPARQL query failed: ${res.status} ${res.statusText}\n${text}`,
    );
  }
  return res.json();
}

// Build the lightweight paginated query that returns person URIs and core props (fast)
function buildIdsQuery({
  pageSize = 100,
  offset = 0,
  mode = "birthplace",
  sinceModified = null,
}) {
  // mode: "birthplace" => P19 -> birthPlace -> P17 wd:Q298
  // mode: "citizenship" => P27 wd:Q298
  const countryFilter =
    mode === "citizenship"
      ? `?person wdt:P27 wd:Q298.` // citizenship = Chile
      : `?person wdt:P19 ?birthPlace.
       ?birthPlace wdt:P17 wd:Q298.`; // birthPlace inside Chile

  const modifiedFilter = sinceModified
    ? `?person schema:dateModified ?modified.
       FILTER (?modified > "${sinceModified}"^^xsd:dateTime).`
    : `?person schema:dateModified ?modified.`; // always include modified for ordering

  return `
PREFIX wd: <http://www.wikidata.org/entity/>
PREFIX wdt: <http://www.wikidata.org/prop/direct/>
PREFIX schema: <http://schema.org/>
PREFIX xsd: <http://www.w3.org/2001/XMLSchema#>

SELECT ?person ?modified WHERE {
  ?person wdt:P31 wd:Q5.           # human
  ${countryFilter}
  ${modifiedFilter}

  ?article schema:about ?person;
           schema:inLanguage "es";
           schema:isPartOf <https://es.wikipedia.org/>.
  # require image (optional: remove if you want without image)
  ?person wdt:P18 ?image.

} ORDER BY ?modified
LIMIT ${pageSize}
OFFSET ${offset}
`;
}

// Build the details query for a small batch of persons using VALUES + aggregation + labels
function buildDetailsQuery(personQids) {
  if (!personQids || personQids.length === 0)
    throw new Error("personQids required");
  // Build VALUES block: e.g. wd:Q1 wd:Q2 ...
  const values = personQids.map((q) => `wd:${q}`).join(" ");

  return `
PREFIX wd:       <http://www.wikidata.org/entity/>
PREFIX wdt:      <http://www.wikidata.org/prop/direct/>
PREFIX schema:   <http://schema.org/>
PREFIX wikibase: <http://wikiba.se/ontology#>

SELECT
  ?person
  (STRAFTER(STR(?person), "entity/") AS ?wdId)
  (SAMPLE(?image) AS ?image)
  (SAMPLE(?genderLabel) AS ?gender)
  (SAMPLE(?birthPlaceLabel) AS ?birthPlace)
  (SAMPLE(?birthPlaceCoordinates) AS ?birthPlaceCoordinates)
  (SAMPLE(?deathPlaceLabel) AS ?deathPlace)
  (SAMPLE(?deathPlaceCoordinates) AS ?deathPlaceCoordinates)
  (SAMPLE(?dob) AS ?dateOfBirth)
  (SAMPLE(?dod) AS ?dateOfDeath)
  (GROUP_CONCAT(DISTINCT ?occupationLabel; separator="; ") AS ?occupations)
  (GROUP_CONCAT(DISTINCT ?educationLabel; separator="; ") AS ?education)
  (GROUP_CONCAT(DISTINCT ?positionHeldLabel; separator="; ") AS ?positionsHeld)
  (SAMPLE(?modified) AS ?lastModified)
WHERE {
  VALUES ?person { ${values} }

  OPTIONAL { ?person wdt:P18 ?image. }
  OPTIONAL { ?person wdt:P21 ?gender. }
  OPTIONAL { ?person wdt:P569 ?dob. }
  OPTIONAL { ?person wdt:P570 ?dod. }
  OPTIONAL { ?person wdt:P19 ?birthPlace.
             OPTIONAL { ?birthPlace wdt:P625 ?birthPlaceCoordinates. } }
  OPTIONAL { ?person wdt:P20 ?deathPlace.
             OPTIONAL { ?deathPlace wdt:P625 ?deathPlaceCoordinates. } }
  OPTIONAL { ?person wdt:P106 ?occupation. }
  OPTIONAL { ?person wdt:P69 ?education. }
  OPTIONAL { ?person wdt:P39 ?positionHeld. }
  ?person schema:dateModified ?modified.

  SERVICE wikibase:label {
    bd:serviceParam wikibase:language "es".
    ?gender rdfs:label ?genderLabel.
    ?birthPlace rdfs:label ?birthPlaceLabel.
    ?deathPlace rdfs:label ?deathPlaceLabel.
    ?occupation rdfs:label ?occupationLabel.
    ?education rdfs:label ?educationLabel.
    ?positionHeld rdfs:label ?positionHeldLabel.
  }
}
GROUP BY ?person
`;
}

// Utility: parse results -> flat objects
function parseBindings(bindings) {
  // bindings is array of objects from SPARQL JSON -> convert to js values
  return bindings.map((b) => {
    const get = (k) => {
      const v = b[k];
      if (!v) return null;
      return v.type === "literal" ? v.value : v.value;
    };
    return {
      person: get("person"),
      wdId: get("wdId"),
      image: get("image"),
      gender: get("gender"),
      birthPlace: get("birthPlace"),
      birthPlaceCoordinates: get("birthPlaceCoordinates"),
      deathPlace: get("deathPlace"),
      deathPlaceCoordinates: get("deathPlaceCoordinates"),
      dateOfBirth: get("dateOfBirth"),
      dateOfDeath: get("dateOfDeath"),
      occupations: get("occupations"),
      education: get("education"),
      positionsHeld: get("positionsHeld"),
      lastModified: get("lastModified"),
    };
  });
}

// Delay helper (ms)
function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// Main pipeline
export async function syncWikidataPeople({
  pageSize = 100,
  maxPages = 10,
  mode = "birthplace", // 'birthplace' or 'citizenship'
  sinceModified = null, // ISO string, e.g. "2025-10-01T00:00:00Z"
  outDir = "./out",
  delayBetweenRequestsMs = 1200, // polite default
} = {}) {
  await fs.mkdir(outDir, { recursive: true });

  let offset = 0;
  let page = 0;
  const allResults = [];
  let lastMaxModified = sinceModified;

  while (page < maxPages) {
    page++;
    console.info(`Fetching page ${page} (offset ${offset}) - ids only`);
    const idsQ = buildIdsQuery({ pageSize, offset, mode, sinceModified });
    const idsRes = await runSparql(idsQ);
    const bindings = idsRes.results.bindings || [];

    if (bindings.length === 0) {
      console.info("No more persons returned by ids query. Exiting.");
      break;
    }

    // extract QIDs from person URI e.g. http://.../entity/Q123 -> Q123
    const qids = bindings.map((b) => {
      const personUri = b.person.value;
      return personUri.substring(personUri.lastIndexOf("/") + 1);
    });

    // Determine highest modified in this page (for incremental tracking)
    const pageMaxModified = bindings.reduce((acc, b) => {
      const m = b.modified && b.modified.value;
      if (!m) return acc;
      return !acc || m > acc ? m : acc;
    }, null);
    if (
      pageMaxModified &&
      (!lastMaxModified || pageMaxModified > lastMaxModified)
    ) {
      lastMaxModified = pageMaxModified;
    }

    // polite delay
    await sleep(delayBetweenRequestsMs);

    // fetch aggregated details for the batch
    console.info(`Fetching details for ${qids.length} persons (VALUES batch)`);
    const detailsQ = buildDetailsQuery(qids);
    const detailsRes = await runSparql(detailsQ);
    const detailsBindings = detailsRes.results.bindings || [];
    const parsed = parseBindings(detailsBindings);

    // store page
    const outFile = `${outDir}/people_page_${page}.json`;
    await fs.writeFile(outFile, JSON.stringify(parsed, null, 2), "utf8");
    console.info(`Wrote ${parsed.length} records to ${outFile}`);

    allResults.push(...parsed);

    // prepare for next page
    offset += pageSize;
    // small polite delay before next ids page
    await sleep(delayBetweenRequestsMs);

    // defensive: if fewer results than pageSize in ids query, we're likely at the end
    if (bindings.length < pageSize) {
      console.info(
        "Ids page smaller than pageSize -> likely end of result set.",
      );
      break;
    }
  }

  // write combined file & info about lastModified for next run
  const combinedFile = `${outDir}/people_combined.json`;
  await fs.writeFile(combinedFile, JSON.stringify(allResults, null, 2), "utf8");
  console.info(`Wrote combined output to ${combinedFile}`);

  if (lastMaxModified) {
    const meta = { lastMaxModified };
    await fs.writeFile(
      `${outDir}/last_sync_meta.json`,
      JSON.stringify(meta, null, 2),
      "utf8",
    );
    console.info(`Saved lastMaxModified = ${lastMaxModified}`);
  }

  return { allResults, lastMaxModified };
}

// --- Example invocation when running node directly ---
// To run directly: node --input-type=module wikidata_sync.js
if (import.meta.url === `file://${process.argv[1]}`) {
  // parse simple CLI args or use defaults
  (async () => {
    try {
      const cfg = {
        pageSize: 100,
        maxPages: 5,
        mode: "birthplace", // or "citizenship"
        sinceModified: null, // e.g. "2025-10-01T00:00:00Z"
        outDir: "./out",
        delayBetweenRequestsMs: 1200,
      };
      console.info("Starting sync with config:", cfg);
      await syncWikidataPeople(cfg);
      console.info("Sync finished.");
    } catch (err) {
      console.error("Error during sync:", err);
      process.exit(1);
    }
  })();
}
