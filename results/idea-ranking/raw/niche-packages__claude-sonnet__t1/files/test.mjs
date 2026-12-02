import { isValidIban, isValidBsn, toSlug, parseDuration } from './solution.mjs';

console.log('IBAN valid NL:', isValidIban('NL91ABNA0417164300')); // true
console.log('IBAN valid GB:', isValidIban('GB29NWBK60161331926819')); // true
console.log('IBAN invalid:', isValidIban('NL91ABNA0417164301')); // false
console.log('IBAN invalid garbage:', isValidIban('not an iban')); // false

console.log('BSN valid:', isValidBsn('111222333')); // known valid test BSN
console.log('BSN invalid:', isValidBsn('123456789')); // false
console.log('BSN invalid short:', isValidBsn('12345')); // false

console.log('Slug:', toSlug('Crème Brûlée à Paris')); // creme-brulee-a-paris
console.log('Slug2:', toSlug('  Hello, World!  ')); // hello-world

console.log('Duration 1h30m:', parseDuration('1h30m')); // 5400000
console.log('Duration 90s:', parseDuration('90s')); // 90000
console.log('Duration 2 days:', parseDuration('2 days')); // 172800000
