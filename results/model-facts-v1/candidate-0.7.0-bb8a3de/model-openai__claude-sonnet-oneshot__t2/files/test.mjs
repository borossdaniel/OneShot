import { extractCity, estimateCostUsd } from "./solution.mjs";

const city = await extractCity("The weather in Paris is lovely today.");
console.log("city:", city);

const cost = estimateCostUsd(1000, 50);
console.log("estimated cost for 1000 in / 50 out tokens: $" + cost.toFixed(6));
