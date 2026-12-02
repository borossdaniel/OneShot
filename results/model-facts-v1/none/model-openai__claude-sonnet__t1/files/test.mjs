import { extractCity, estimateCostUsd } from './solution.mjs';

console.log('estimateCostUsd(1000, 50) =', estimateCostUsd(1000, 50));

const city = await extractCity('I just got back from a wonderful week in Paris visiting the Louvre.');
console.log('extractCity result:', city);
