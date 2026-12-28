const C = require('./engine.js');
const assert = require('assert');

// perft
const p1 = C.perft(C.parseFEN(C.START_FEN), 1);
const p2 = C.perft(C.parseFEN(C.START_FEN), 2);
const p3 = C.perft(C.parseFEN(C.START_FEN), 3);
console.log('perft 1,2,3 =', p1, p2, p3);
assert.strictEqual(p1, 20);
assert.strictEqual(p2, 400);
assert.strictEqual(p3, 8902);

// Kiwipete depth 2 = 2039
const K = 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1';
const k2 = C.perft(C.parseFEN(K), 2);
console.log('kiwipete perft2 =', k2);
assert.strictEqual(k2, 2039);

// SAN
let s = C.parseFEN(C.START_FEN);
const m = C.parseMove(s, 'e4');
console.log('e4 ->', C.moveToUci(m), C.san(s, m));
assert.strictEqual(C.san(s, m), 'e4');

const m2 = C.parseMove(C.parseFEN(C.START_FEN), 'Nf3');
assert.strictEqual(C.san(C.parseFEN(C.START_FEN), m2), 'Nf3');

// statuses
const mate = 'rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 0 1';
console.log('fool mate status:', C.status(C.parseFEN(mate)));

// bestMove from start
const t0 = Date.now();
const b = C.bestMove(C.parseFEN(C.START_FEN), 2);
console.log('best move depth2:', C.moveToUci(b), C.san(C.parseFEN(C.START_FEN), b), (Date.now() - t0) + 'ms');

// play random-ish game to the end
let st = C.parseFEN(C.START_FEN), n = 0;
while (n < 120) {
  const stt = C.status(st);
  if (!['ok', 'check'].includes(stt)) { console.log('game over:', stt, 'moves:', n); break; }
  const mm = C.bestMove(st, 2);
  st = C.makeMove(st, mm);
  n++;
}
console.log('fen sample:', C.toFEN(st));

console.log('ALL OK');