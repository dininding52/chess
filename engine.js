/* Шахматный движок: правила, SAN, статус партии, простой ИИ.
   Работает и в браузере (window.Chess), и в Node (module.exports). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Chess = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const FILES = 'abcdefgh';
  const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

  const KN = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];
  const KG = [[1, 1], [1, 0], [1, -1], [0, 1], [0, -1], [-1, 1], [-1, 0], [-1, -1]];
  const DIAG = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
  const ORTH = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const QUEEN = DIAG.concat(ORTH);

  const idx = (f, r) => r * 8 + f;
  const inB = (f, r) => f >= 0 && f < 8 && r >= 0 && r < 8;
  const fileOf = i => i & 7;
  const rankOf = i => i >> 3;
  const other = c => (c === 'w' ? 'b' : 'w');
  const colorOf = p => (p === p.toUpperCase() ? 'w' : 'b');
  const toAlg = i => FILES[fileOf(i)] + (rankOf(i) + 1);
  const fromAlg = a => idx(FILES.indexOf(a[0]), +a[1] - 1);

  /* ---------- FEN ---------- */

  function parseFEN(fen) {
    const p = (fen || START_FEN).trim().split(/\s+/);
    const board = new Array(64).fill(null);
    let i = 56;
    for (const ch of p[0]) {
      if (ch === '/') i -= 16;
      else if (ch >= '1' && ch <= '8') i += +ch;
      else board[i++] = ch;
    }
    return {
      board,
      turn: p[1] === 'b' ? 'b' : 'w',
      castling: p[2] && p[2] !== '-' ? p[2] : '',
      ep: p[3] && p[3] !== '-' ? fromAlg(p[3]) : -1,
      halfmove: p[4] ? +p[4] : 0,
      fullmove: p[5] ? +p[5] : 1,
    };
  }

  function toFEN(s) {
    let out = '';
    for (let r = 7; r >= 0; r--) {
      let empty = 0;
      for (let f = 0; f < 8; f++) {
        const p = s.board[idx(f, r)];
        if (!p) { empty++; continue; }
        if (empty) { out += empty; empty = 0; }
        out += p;
      }
      if (empty) out += empty;
      if (r) out += '/';
    }
    return [out, s.turn, s.castling || '-', s.ep >= 0 ? toAlg(s.ep) : '-', s.halfmove, s.fullmove].join(' ');
  }

  /* ---------- атаки ---------- */

  function attacked(s, sqi, by) {
    const b = s.board, f = fileOf(sqi), r = rankOf(sqi);

    const pr = by === 'w' ? r - 1 : r + 1;
    const pawn = by === 'w' ? 'P' : 'p';
    for (const df of [-1, 1]) {
      if (inB(f + df, pr) && b[idx(f + df, pr)] === pawn) return true;
    }

    const kn = by === 'w' ? 'N' : 'n';
    for (const [df, dr] of KN) {
      if (inB(f + df, r + dr) && b[idx(f + df, r + dr)] === kn) return true;
    }

    const kg = by === 'w' ? 'K' : 'k';
    for (const [df, dr] of KG) {
      if (inB(f + df, r + dr) && b[idx(f + df, r + dr)] === kg) return true;
    }

    const rq = by === 'w' ? 'RQ' : 'rq';
    for (const [df, dr] of ORTH) {
      let nf = f + df, nr = r + dr;
      while (inB(nf, nr)) {
        const p = b[idx(nf, nr)];
        if (p) { if (rq.includes(p)) return true; break; }
        nf += df; nr += dr;
      }
    }

    const bq = by === 'w' ? 'BQ' : 'bq';
    for (const [df, dr] of DIAG) {
      let nf = f + df, nr = r + dr;
      while (inB(nf, nr)) {
        const p = b[idx(nf, nr)];
        if (p) { if (bq.includes(p)) return true; break; }
        nf += df; nr += dr;
      }
    }

    return false;
  }

  function kingSq(s, color) {
    return s.board.indexOf(color === 'w' ? 'K' : 'k');
  }

  function inCheck(s, color) {
    color = color || s.turn;
    const k = kingSq(s, color);
    return k >= 0 && attacked(s, k, other(color));
  }

  /* ---------- генерация ходов ---------- */

  function genPseudo(s, color, capsOnly) {
    const b = s.board, ms = [];
    const add = m => { if (!capsOnly || m.capture) ms.push(m); };

    for (let i = 0; i < 64; i++) {
      const p = b[i];
      if (!p || colorOf(p) !== color) continue;
      const t = p.toLowerCase(), f = fileOf(i), r = rankOf(i);

      if (t === 'p') {
        const dir = color === 'w' ? 1 : -1;
        const promoRank = color === 'w' ? 7 : 0;
        const r1 = r + dir;
        if (inB(f, r1) && !b[idx(f, r1)]) {
          const to = idx(f, r1);
          if (r1 === promoRank) {
            for (const q of ['q', 'r', 'b', 'n']) ms.push({ from: i, to, promo: q });
          } else if (!capsOnly) {
            ms.push({ from: i, to });
            const r2 = r + 2 * dir;
            if (r === (color === 'w' ? 1 : 6) && !b[idx(f, r2)]) ms.push({ from: i, to: idx(f, r2), double: true });
          }
        }
        for (const df of [-1, 1]) {
          const nf = f + df, nr = r + dir;
          if (!inB(nf, nr)) continue;
          const to = idx(nf, nr), q = b[to];
          if (q && colorOf(q) !== color) {
            if (nr === promoRank) for (const qq of ['q', 'r', 'b', 'n']) ms.push({ from: i, to, promo: qq, capture: q.toLowerCase() });
            else ms.push({ from: i, to, capture: q.toLowerCase() });
          } else if (!q && to === s.ep) {
            ms.push({ from: i, to, capture: 'p', ep: true });
          }
        }
      } else if (t === 'n' || t === 'k') {
        for (const [df, dr] of (t === 'n' ? KN : KG)) {
          const nf = f + df, nr = r + dr;
          if (!inB(nf, nr)) continue;
          const to = idx(nf, nr), q = b[to];
          if (q && colorOf(q) === color) continue;
          add(q ? { from: i, to, capture: q.toLowerCase() } : { from: i, to });
        }
      } else {
        const dirs = t === 'b' ? DIAG : t === 'r' ? ORTH : QUEEN;
        for (const [df, dr] of dirs) {
          let nf = f + df, nr = r + dr;
          while (inB(nf, nr)) {
            const to = idx(nf, nr), q = b[to];
            if (q) {
              if (colorOf(q) !== color) add({ from: i, to, capture: q.toLowerCase() });
              break;
            }
            add({ from: i, to });
            nf += df; nr += dr;
          }
        }
      }
    }

    if (!capsOnly) {
      const rank = color === 'w' ? 0 : 7;
      const king = color === 'w' ? 'K' : 'k';
      const rook = color === 'w' ? 'R' : 'r';
      const home = idx(4, rank);
      if (b[home] === king && !attacked(s, home, other(color))) {
        const kSide = color === 'w' ? 'K' : 'k';
        const qSide = color === 'w' ? 'Q' : 'q';
        if (s.castling.includes(kSide) && b[idx(5, rank)] === null && b[idx(6, rank)] === null &&
            b[idx(7, rank)] === rook && !attacked(s, idx(5, rank), other(color)) &&
            !attacked(s, idx(6, rank), other(color))) {
          ms.push({ from: home, to: idx(6, rank), castle: 'K' });
        }
        if (s.castling.includes(qSide) && b[idx(3, rank)] === null && b[idx(2, rank)] === null &&
            b[idx(1, rank)] === null && b[idx(0, rank)] === rook &&
            !attacked(s, idx(3, rank), other(color)) && !attacked(s, idx(2, rank), other(color))) {
          ms.push({ from: home, to: idx(2, rank), castle: 'Q' });
        }
      }
    }

    return ms;
  }

  function makeMove(s, m) {
    const p = s.board[m.from];
    const white = colorOf(p) === 'w';
    const n = {
      board: s.board.slice(),
      turn: other(s.turn),
      castling: s.castling,
      ep: -1,
      halfmove: s.halfmove + 1,
      fullmove: s.fullmove + (s.turn === 'b' ? 1 : 0),
    };

    n.board[m.from] = null;

    if (m.ep) n.board[idx(fileOf(m.to), rankOf(m.from))] = null;

    if (m.castle) {
      const rank = rankOf(m.from);
      if (m.castle === 'K') {
        n.board[idx(5, rank)] = n.board[idx(7, rank)];
        n.board[idx(7, rank)] = null;
      } else {
        n.board[idx(3, rank)] = n.board[idx(0, rank)];
        n.board[idx(0, rank)] = null;
      }
    }

    n.board[m.to] = m.promo ? (white ? m.promo.toUpperCase() : m.promo) : p;

    if (p.toLowerCase() === 'p' || m.capture) n.halfmove = 0;
    if (m.double) n.ep = idx(fileOf(m.from), rankOf(m.from) + (white ? 1 : -1));

    let rights = n.castling;
    const drop = ch => { rights = rights.split(ch).join(''); };
    if (p.toLowerCase() === 'k') { drop('K'); drop('Q'); }
    if (p === 'R') { if (m.from === idx(0, 0)) drop('Q'); if (m.from === idx(7, 0)) drop('K'); }
    if (p === 'r') { if (m.from === idx(0, 7)) drop('q'); if (m.from === idx(7, 7)) drop('k'); }
    if (m.to === idx(0, 0)) drop('Q');
    if (m.to === idx(7, 0)) drop('K');
    if (m.to === idx(0, 7)) drop('q');
    if (m.to === idx(7, 7)) drop('k');
    n.castling = rights;

    return n;
  }

  function legalMoves(s, color) {
    color = color || s.turn;
    const out = [];
    for (const m of genPseudo(s, color, false)) {
      const n = makeMove(s, m);
      const k = kingSq(n, color);
      if (k < 0 || !attacked(n, k, other(color))) out.push(m);
    }
    return out;
  }

  /* ---------- нотация ---------- */

  function moveToUci(m) {
    return toAlg(m.from) + toAlg(m.to) + (m.promo || '');
  }

  function san(s, m) {
    const p = s.board[m.from];
    const t = p.toLowerCase();
    let out;

    if (m.castle) {
      out = m.castle === 'K' ? 'O-O' : 'O-O-O';
    } else if (t === 'p') {
      out = (m.capture ? FILES[fileOf(m.from)] + 'x' : '') + toAlg(m.to) + (m.promo ? '=' + m.promo.toUpperCase() : '');
    } else {
      const rivals = legalMoves(s, s.turn).filter(o =>
        o.to === m.to && o.from !== m.from && s.board[o.from] &&
        s.board[o.from].toLowerCase() === t);
      let dis = '';
      if (rivals.length) {
        const sameFile = rivals.some(o => fileOf(o.from) === fileOf(m.from));
        const sameRank = rivals.some(o => rankOf(o.from) === rankOf(m.from));
        if (!sameFile) dis = FILES[fileOf(m.from)];
        else if (!sameRank) dis = String(rankOf(m.from) + 1);
        else dis = toAlg(m.from);
      }
      out = t.toUpperCase() + dis + (m.capture ? 'x' : '') + toAlg(m.to);
    }

    const after = makeMove(s, m);
    if (inCheck(after)) out += legalMoves(after).length ? '+' : '#';
    return out;
  }

  function parseMove(s, text) {
    const legal = legalMoves(s);
    const raw = String(text || '').trim().toLowerCase().replace(/[–—]/g, '-').replace(/\s+/g, '');
    if (!raw) return null;

    let compact = raw.replace(/[^a-h1-8qrbn]/g, '');
    let best = null;
    for (const m of legal) if (moveToUci(m) === compact) { best = m; break; }
    if (best) return best;

    const cast = raw.replace(/0/g, 'o');
    for (const m of legal) {
      if (m.castle === 'K' && cast === 'o-o') return m;
      if (m.castle === 'Q' && cast === 'o-o-o') return m;
    }

    const norm = x => x.toLowerCase().replace(/[+#!?]/g, '').replace(/[x:=+-]/g, '').replace(/0/g, 'o');
    const target = norm(raw);
    for (const m of legal) if (norm(san(s, m)) === target) return m;

    return null;
  }

  /* ---------- статус ---------- */

  function insufficient(s) {
    const c = {};
    for (const p of s.board) if (p) c[p.toLowerCase()] = (c[p.toLowerCase()] || 0) + 1;
    if (c.p || c.r || c.q) return false;
    return (c.n || 0) + (c.b || 0) <= 1;
  }

  function status(s) {
    const ms = legalMoves(s);
    const chk = inCheck(s);
    if (!ms.length) return chk ? 'checkmate' : 'stalemate';
    if (s.halfmove >= 100) return 'draw50';
    if (insufficient(s)) return 'material';
    return chk ? 'check' : 'ok';
  }

  /* ---------- простой ИИ ---------- */

  const PVAL = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };

  function posBonus(t, f, r, white) {
    const rr = white ? r : 7 - r;
    const center = Math.round((7 - (Math.abs(3.5 - f) + Math.abs(3.5 - r))) * 3);
    if (t === 'p') return rr * 6 + center;
    if (t === 'n' || t === 'b') return center * 3;
    if (t === 'r') return rr * 2;
    if (t === 'q') return center;
    if (t === 'k') return rr < 2 ? 12 : -center * 2;
    return 0;
  }

  function evaluate(s) {
    let sc = 0;
    for (let i = 0; i < 64; i++) {
      const p = s.board[i];
      if (!p) continue;
      const t = p.toLowerCase(), white = colorOf(p) === 'w';
      const v = PVAL[t] + posBonus(t, fileOf(i), rankOf(i), white);
      sc += white ? v : -v;
    }
    return s.turn === 'w' ? sc : -sc;
  }

  function orderMoves(ms) {
    return ms.sort((a, b) =>
      (PVAL[b.capture] || 0) - (PVAL[a.capture] || 0) +
      (b.promo ? 700 : 0) - (a.promo ? 700 : 0));
  }

  function search(s, depth, alpha, beta, ply) {
    const ms = legalMoves(s);
    if (!ms.length) return inCheck(s) ? -100000 + ply : 0;
    if (depth <= 0) return evaluate(s);

    orderMoves(ms);
    let bestScore = -Infinity;
    for (const m of ms) {
      const v = -search(makeMove(s, m), depth - 1, -beta, -alpha, ply + 1);
      if (v > bestScore) bestScore = v;
      if (v > alpha) alpha = v;
      if (alpha >= beta) break;
    }
    return bestScore;
  }

  function bestMove(s, depth) {
    depth = depth || 2;
    const ms = legalMoves(s);
    if (!ms.length) return null;

    let scored = ms.map(m => ({ m, v: -search(makeMove(s, m), depth - 1, -Infinity, Infinity, 1) + Math.random() * 6 }));
    scored.sort((a, b) => b.v - a.v);
    const top = scored.filter(x => x.v >= scored[0].v - 12);
    return top[Math.floor(Math.random() * top.length)].m;
  }

  /* ---------- perft (для тестов) ---------- */

  function perft(s, depth) {
    if (depth === 0) return 1;
    const ms = legalMoves(s);
    if (depth === 1) return ms.length;
    let n = 0;
    for (const m of ms) n += perft(makeMove(s, m), depth - 1);
    return n;
  }

  return {
    START_FEN,
    parseFEN, toFEN,
    legalMoves, makeMove, moveToUci, parseMove, san,
    inCheck, kingSq, status, insufficient, attacked,
    bestMove, perft,
    colorOf, toAlg, fromAlg, fileOf, rankOf,
  };
});