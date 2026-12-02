assert(1 + 1 === 2);

function assert(condition) {
  if (!condition) {
    throw new Error('assertion failed');
  }
}

console.log('ok');
