import {
  createSignal,
  createMemo,
  For,
  Show,
  createEffect,
  onCleanup,
} from "solid-js";
import type { PersonAPI } from "../pages/people.json";

type Question = {
  type: "birthDate" | "occupation" | "birthPlace";
  question: string;
  options: PersonAPI[number][];
  correctAnswer: PersonAPI[number];
};

type GameScore = {
  day: string;
  score: number;
  selections: number[];
};

export function Game({ people }: { people: PersonAPI }) {
  const [selectedAnswers, setSelectedAnswers] = createSignal<number[]>([]);
  const [currentQuestionIndex, setCurrentQuestionIndex] = createSignal(0);

  const today = new Date();
  const day =
    today.getFullYear() * 10000 + today.getMonth() * 100 + today.getDate();
  const todayString = today.toISOString().split("T")[0];

  let dialog!: HTMLDialogElement;

  const [scores, setScores] = useLocalStorage<GameScore[]>(
    "chilenos-game-scores",
    [],
  );

  const todayInfo = createMemo(() => {
    const score = scores().find((s) => s.day === todayString);
    return score ?? null;
  });

  const todayScore = createMemo(() => todayInfo()?.score ?? null);

  function setTodayScore(newScore: number, selections: number[]) {
    setScores((scores) => {
      const filteredScores = scores.filter((s) => s.day !== todayString);
      filteredScores.push({ day: todayString, score: newScore, selections });
      filteredScores.sort((a, b) => b.day.localeCompare(a.day));
      return filteredScores;
    });
  }

  const questions = createMemo(() => getQuestions({ day, people }));

  const currentQuestion = createMemo(() => questions()[currentQuestionIndex()]);

  const score = createMemo(() => {
    let correct = 0;
    questions().forEach((question, index) => {
      const selectedIndex = selectedAnswers()[index];
      if (
        selectedIndex !== undefined &&
        question.options[selectedIndex] === question.correctAnswer
      ) {
        correct++;
      }
    });
    return correct;
  });

  const handleAnswerSelect = (optionIndex: number) => {
    const newAnswers = [...selectedAnswers()];
    newAnswers[currentQuestionIndex()] = optionIndex;
    setSelectedAnswers(newAnswers);

    if (currentQuestionIndex() < questions().length - 1) {
      setCurrentQuestionIndex(currentQuestionIndex() + 1);
    } else {
      setTodayScore(score(), newAnswers);
    }
  };

  return (
    <>
      <button
        onClick={() => dialog.showModal()}
        class="block mx-auto mb-4 px-4 py-2 bg-stone-900 text-white"
      >
        {todayScore() !== null
          ? `Resultados pregunats del día: ${todayScore()}/3`
          : "Pregunats del día"}
      </button>

      <dialog ref={dialog}>
        <div class="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div class="bg-white border border-stone-900 max-w-4xl w-full max-h-[90vh] overflow-y-auto">
            <div class="p-6">
              <div class="flex justify-between items-center mb-6">
                <h2 class="text-xl font-bold">
                  Pregunatas diarias - {today.toLocaleDateString()}
                </h2>
                <button
                  onClick={() => dialog.close()}
                  class="text-stone-600 hover:text-stone-900 text-xl leading-none"
                >
                  ×
                </button>
              </div>

              <Show when={todayInfo()}>
                {(info) => (
                  <div class="text-center">
                    <div class="space-y-4">
                      <For each={questions()}>
                        {(q, qIndex) => (
                          <div class="flex justify-center items-center gap-8">
                            <div class="text-xl font-bold flex items-right w-42">
                              {q.question}
                            </div>
                            <div class="grid grid-cols-4 gap-2 justify-center w-fit">
                              <For each={q.options}>
                                {(answer, aIndex) => {
                                  const isCorrect = createMemo(
                                    () =>
                                      q.options.indexOf(q.correctAnswer) ===
                                      aIndex(),
                                  );
                                  const isWrong = createMemo(
                                    () =>
                                      !isCorrect() &&
                                      info().selections[qIndex()] === aIndex(),
                                  );
                                  const isneutral = createMemo(
                                    () => !isCorrect() && !isWrong(),
                                  );
                                  return (
                                    <div
                                      classList={{
                                        "border w-[var(--w)] relative": true,
                                        "bg-stone-100 border-stone-900":
                                          isneutral(),
                                        "bg-green-100 border-green-900":
                                          isCorrect(),
                                        "bg-red-100 border-red-900": isWrong(),
                                      }}
                                    >
                                      <img
                                        class="w-[var(--w)] h-[var(--h)] bg-stone-400"
                                        {...answer.img.attributes}
                                        src={answer.img.src}
                                      />
                                      <div class="p-1 h-[3lh] w-full">
                                        <a href={answer.wikiUrl}>
                                          <div class="block leading-tight overflow-ellipsis max-h-[3lh] line-clamp-3 w-full text-sm">
                                            {answer.name}
                                          </div>
                                          <div
                                            aria-hidden="true"
                                            class="absolute inset-0"
                                          />
                                        </a>
                                      </div>
                                    </div>
                                  );
                                }}
                              </For>
                            </div>
                          </div>
                        )}
                      </For>
                    </div>
                  </div>
                )}
              </Show>

              <Show when={!todayInfo()}>
                <div class="mb-6">
                  <h3 class="text-lg font-semibold text-center mb-4">
                    Pregunta {currentQuestionIndex() + 1} de{" "}
                    {questions().length}: {currentQuestion().question}
                  </h3>

                  <div class="grid grid-cols-4 gap-4 mx-auto w-fit">
                    <For each={currentQuestion().options}>
                      {(person, index) => (
                        <button
                          class="border w-[var(--w)] border-stone-900 bg-white relative"
                          onClick={() => handleAnswerSelect(index())}
                        >
                          <img
                            class="w-[var(--w)] h-[var(--h)] bg-stone-400"
                            {...person.img.attributes}
                            src={person.img.src}
                          />
                          <div class="p-1 h-[3lh] w-full">
                            <div class="block leading-tight overflow-ellipsis max-h-[3lh] line-clamp-3 w-full text-sm">
                              {person.name}
                            </div>
                          </div>
                        </button>
                      )}
                    </For>
                  </div>
                </div>
              </Show>
            </div>
          </div>
        </div>
      </dialog>
    </>
  );
}

function getQuestions({
  day,
  people,
}: {
  day: number;
  people: PersonAPI;
}): Question[] {
  const randomizer = new Randomizer(day);
  const questionList: Question[] = [];

  // Question 1: Who was born first?
  const birthDatePeople = people.filter(
    (person) => person.dateOfBirth && person.dateOfBirth.trim() !== "",
  );

  if (birthDatePeople.length >= 4) {
    const selected = randomizer.pickWithoutReplacement(birthDatePeople, 4);
    const sortedByBirth = selected.sort((a, b) => {
      const dateA = new Date(a.dateOfBirth!);
      const dateB = new Date(b.dateOfBirth!);
      return dateA.getTime() - dateB.getTime();
    });
    const correctAnswer = sortedByBirth[0];
    const options = randomizer.shuffle(selected);

    questionList.push({
      type: "birthDate",
      question: "¿Quién nació primero?",
      options,
      correctAnswer,
    });
  }

  // Question 2: Who has a specific occupation?
  const occupationPeople = people.filter(
    (person) => person.occupations && person.occupations.trim() !== "",
  );
  if (occupationPeople.length >= 4) {
    const shuffled = randomizer.shuffle(occupationPeople);
    const correctAnswer = shuffled[0];
    const occupation = correctAnswer.occupations!.split(",")[0].trim();

    // Get 3 more people with different occupations
    const otherPeople = shuffled
      .slice(1)
      .filter(
        (person) =>
          !person.occupations!.toLowerCase().includes(occupation.toLowerCase()),
      )
      .slice(0, 3);

    if (otherPeople.length >= 3) {
      const options = randomizer.shuffle([correctAnswer, ...otherPeople]);

      questionList.push({
        type: "occupation",
        question: `¿Quién es/era un ${occupation}?`,
        options,
        correctAnswer,
      });
    }
  }

  // Question 3: Who was born in a specific place?
  const birthPlacePeople = people.filter(
    (person) => person.birthPlace && person.birthPlace.trim() !== "",
  );
  if (birthPlacePeople.length >= 4) {
    const shuffled = randomizer.shuffle(birthPlacePeople);
    const correctAnswer = shuffled[0];
    const birthPlace = correctAnswer.birthPlace!;

    // Get 3 more people born in different places
    const otherPeople = shuffled
      .slice(1)
      .filter(
        (person) =>
          person.birthPlace!.toLowerCase() !== birthPlace.toLowerCase(),
      )
      .slice(0, 3);

    if (otherPeople.length >= 3) {
      const options = randomizer.shuffle([correctAnswer, ...otherPeople]);

      questionList.push({
        type: "birthPlace",
        question: `¿Quién nació en ${birthPlace}?`,
        options,
        correctAnswer,
      });
    }
  }

  return questionList;
}

class Randomizer {
  private seed: number;

  constructor(seed: number) {
    this.seed = seed;
  }

  next(): number {
    this.seed = (this.seed * 9301 + 49297) % 233280;
    return this.seed / 233280;
  }

  shuffle<T>(array: T[]): T[] {
    const result = [...array];
    for (let i = result.length - 1; i > 0; i--) {
      const j = Math.floor(this.next() * (i + 1));
      [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
  }

  pickWithoutReplacement<T>(array: T[], n: number): T[] {
    const result = [];
    const shuffled = this.shuffle(array);
    for (let i = 0; i < n && i < shuffled.length; i++) {
      result.push(shuffled[i]);
    }
    return result;
  }
}

function useLocalStorage<T>(key: string, initialValue: T) {
  let initial = initialValue;
  try {
    const storedValue = localStorage.getItem(key);
    if (storedValue) {
      initial = JSON.parse(storedValue) ?? initialValue;
    }
  } catch (error) {
    console.error(`Error parsing localStorage value for key ${key}:`, error);
  }

  const [value, setValue] = createSignal(initial);

  createEffect(() => {
    localStorage.setItem(key, JSON.stringify(value()));

    const listener = () => {
      const storedValue = localStorage.getItem(key);
      if (storedValue) {
        try {
          setValue(JSON.parse(storedValue) ?? initialValue);
        } catch (error) {
          console.error(
            `Error parsing localStorage value for key ${key}:`,
            error,
          );
        }
      }
    };

    window.addEventListener("storage", listener);
    onCleanup(() => window.removeEventListener("storage", listener));
  }, [key, value]);

  return [value, setValue];
}
