import { Show, For } from "solid-js";
import { getPeople } from "../client";
import { Game } from "./game";

export function App() {
  const people = getPeople();

  return (
    <Show when={people()} fallback={<div>Cargando</div>}>
      {(people) => (
        <>
          <Game people={people()} />
          <ul class="grid justify-items-center gap-2 grid-cols-[repeat(auto-fill,minmax(var(--w),var(--w)))] justify-center">
            <For each={people()}>
              {(person) => (
                <li class="border w-[var(--w)] border-stone-900 bg-white relative">
                  <img
                    class="w-[var(--w)] h-[var(--h)] bg-stone-400"
                    {...person.img.attributes}
                    src={person.img.src}
                  />
                  <div class="p-1 h-[3lh] w-full">
                    <a href={person.wikiUrl}>
                      <div class="block leading-tight overflow-ellipsis max-h-[3lh] line-clamp-3 w-full text-sm">
                        {person.name}
                      </div>
                      <div aria-hidden="true" class="absolute inset-0" />
                    </a>
                  </div>
                </li>
              )}
            </For>
          </ul>
        </>
      )}
    </Show>
  );
}
