import { fresh, turn } from "../lib/business";
import { example } from "../lib/demo";
async function run() {
  const b = example("forma");
  const qs = [
    "How can I get a parking token?",
    "Can I take home fabric swatches?",
    "Compare Luna and Aria",
    "Show me a couch for 3 people",
    "Where are you?",
    "How about fabric care?",
    "Luna price",
    "Do you offer a warranty?",
    "Tell me a joke",
    "Unknown query",
  ];
  const times: number[] = [];
  for (let i = 0; i < 2100; i++) {
    const start = performance.now();
    await turn(fresh("local"), b, qs[i % qs.length]);
    if (i >= 100) times.push(performance.now() - start);
  }
  times.sort((a, b) => a - b);
  console.log(
    "Local single-process chat logic only. Excludes browser, network, D1 and external services.",
  );
  console.log({
    questions: times.length,
    medianMs: times[1000],
    p95Ms: times[1900],
  });
}
void run();
