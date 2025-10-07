import { createHash } from "crypto";

export const SPARQL_ENDPOINT = "https://query.wikidata.org/sparql";
export const DEFAULT_HEADERS = {
  Accept: "application/sparql-results+json",
  "User-Agent": "AstroWikidataLoader/1.0 (contact@example.invalid)",
};

export type IdEntry = { qid: string; modified: string | null };

export async function runSparql(query: string): Promise<any> {
  const res = await fetch(
    SPARQL_ENDPOINT + "?query=" + encodeURIComponent(query),
    {
      headers: DEFAULT_HEADERS,
    },
  );
  if (!res.ok) {
    const txt = await res.text().catch(() => "");
    throw new Error(`SPARQL error ${res.status} ${res.statusText}\n${txt}`);
  }
  return res.json();
}

export function buildIdsQuery({
  pageSize = 100,
  offset = 0,
  mode = "birthplace",
  sinceModified = null,
}: {
  pageSize?: number;
  offset?: number;
  mode?: "birthplace" | "citizenship";
  sinceModified?: string | null;
} = {}): string {
  const countryFilter =
    mode === "citizenship"
      ? `?person wdt:P27 wd:Q298.`
      : `?person wdt:P19 ?birthPlace.
       ?birthPlace wdt:P17 wd:Q298.`;
  const modifiedClause = sinceModified
    ? `?person schema:dateModified ?modified.
       FILTER (?modified > "${sinceModified}"^^xsd:dateTime).`
    : `?person schema:dateModified ?modified.`;
  return `
PREFIX wd: <http://www.wikidata.org/entity/>
PREFIX wdt: <http://www.wikidata.org/prop/direct/>
PREFIX schema: <http://schema.org/>
PREFIX xsd: <http://www.w3.org/2001/XMLSchema#>

SELECT ?person ?modified WHERE {
  ?person wdt:P31 wd:Q5.
  ${countryFilter}
  ${modifiedClause}

  ?article schema:about ?person;
           schema:inLanguage "es";
           schema:isPartOf <https://es.wikipedia.org/>.

  ?person wdt:P18 ?image.
}
ORDER BY ?modified
LIMIT ${pageSize}
OFFSET ${offset}
`;
}

export function parseIdsBindings(bindings: any[] = []): IdEntry[] {
  return bindings
    .map((b) => {
      const personUri = b.person?.value || null;
      const qid = personUri
        ? personUri.substring(personUri.lastIndexOf("/") + 1)
        : null;
      const modified = b.modified?.value || null;
      return { qid, modified };
    })
    .filter((x): x is IdEntry => Boolean(x.qid));
}

export async function fetchIdsPage({
  pageSize = 100,
  offset = 0,
  mode = "birthplace",
  sinceModified = null,
}: {
  pageSize?: number;
  offset?: number;
  mode?: "birthplace" | "citizenship";
  sinceModified?: string | null;
} = {}): Promise<IdEntry[]> {
  const q = buildIdsQuery({ pageSize, offset, mode, sinceModified });
  const res = await runSparql(q);
  const bindings = res.results?.bindings || [];
  return parseIdsBindings(bindings);
}

export function buildDetailsQuery(personQids: string[] = []): string {
  if (!Array.isArray(personQids) || personQids.length === 0)
    throw new Error("personQids array required");

  const values = personQids.map((q) => `wd:${q}`).join(" ");
  return `
PREFIX wd:       <http://www.wikidata.org/entity/>
PREFIX wdt:      <http://www.wikidata.org/prop/direct/>
PREFIX schema:   <http://schema.org/>
PREFIX wikibase: <http://wikiba.se/ontology#>

SELECT
  ?person
  (SAMPLE(STRAFTER(STR(?person), "entity/")) AS ?wdId)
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

export function parseDetailsBindings(bindings: any[] = []) {
  return bindings.map((b) => {
    const get = (k: string) => (b[k] ? b[k].value : null);

    // Cambio: no lanzar error si ?wdId no viene. En su lugar, retornamos el objeto
    // y dejamos que getStableId haga el fallback determinista.
    const wdId = get("wdId") as string | null;

    return {
      wdId,
      person: get("person"),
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

export async function fetchDetailsForQids(personQids: string[] = []) {
  if (!Array.isArray(personQids) || personQids.length === 0) return [];
  const q = buildDetailsQuery(personQids);
  const res = await runSparql(q);
  const bindings = res.results?.bindings || [];
  return parseDetailsBindings(bindings);
}

/*
  Nueva utilidad exportada:
  - getStableId(raw): devuelve un id determinista y único por persona, con orden de preferencia:
    1) raw.wdId (si existe)
    2) último segmento de raw.person (URI)
    3) generación determinista: gen-<sha256[:12]>
  Esta función asegura que **siempre** obtengas un id (100%).
*/
export function getStableId(raw: any): string {
  const wd = raw?.wdId;
  if (wd && typeof wd === "string" && wd.trim() !== "") return wd;

  const personUri = raw?.person;
  if (personUri && typeof personUri === "string") {
    const seg = personUri.split("/").pop();
    if (seg && seg.trim() !== "") return seg;
  }

  // canonical fields to fingerprint - keep stable order
  const canonical = [
    raw?.person ?? "",
    raw?.image ?? "",
    raw?.birthPlace ?? "",
    raw?.birthPlaceCoordinates ?? "",
    raw?.dateOfBirth ?? "",
    raw?.dateOfDeath ?? "",
    raw?.occupations ?? "",
    raw?.education ?? "",
    raw?.positionsHeld ?? "",
    raw?.gender ?? "",
  ];
  const s = JSON.stringify(canonical);
  const hex = createHash("sha256").update(s).digest("hex");
  // truncated but still large enough; prefix to avoid collision with real QIDs
  return `gen-${hex.slice(0, 12)}`;
}