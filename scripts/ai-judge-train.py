#!/usr/bin/env python3
# The computer's trained judgment: fit the network to the decisions tried out (docs/ai.md, "The trained judgment").
#
#   python3 scripts/ai-judge-train.py <data.bin> [more.bin ...] [--out=src/core/judge-data.js] [--epochs=30]
#       [--min=300] [--lam=10] [--emb=6] [--h=12] [--seed=0] [--threads=n] [--json=weights.json] [--part=1]
#       [--wi=0] [--ib=2048]
#
# The data: scripts/ai-judge-data.js (each .bin with its .bin.json beside it). Needs Python 3 with numpy and PyTorch
# (pip install torch; a CPU is enough: a few minutes for 60,000 decisions). Never run by a deploy.
#
# What is fitted (src/core/judge.js is the same arithmetic in the game): for a decision and one of its candidates, the
# candidate's share of the playouts won. Every square is read by one small net (who holds it; for an open one the
# turns each side needs, a few numbers of its own for its game, and, for the square the candidate plays, its tactics'
# reckoning of the move); every line of the board by another, on its three squares' readings, both ways round; the
# lines are summed and maxed, and a last net takes that with the plain score's parts for the candidate. The loss is
# the fit to each candidate's share (cross-entropy) plus, weighted `lam`, the fit of the differences between a
# decision's candidates (each one's share less the decision's mean): the differences are what the choice rests on,
# and the same seeds for every candidate make them far less noisy than the shares.
#
# With --wi above 0 the choices kept from inside the playouts (a data file's .inner, where it has one) are fitted
# too, weighted `wi`, `ib` of them drawn for every step: the candidate the quick computer took, and how that playout
# ended. One result each, but from every stage of a match. Off by default: measured, it did not help (docs/ai.md).
#
# Held out for checking: one part in eight of the decisions, in whole runs of the file (a match's decisions lie
# together). Printed for them: how much more often the network's pick won its playouts than the plain score's pick
# did, a decision ("+0.0090" is nine matches in a thousand, at every decision where there is a choice). --part=0.5
# fits to half of the other decisions only: fitted at a few sizes, it shows whether more practice matches would help.
#
# Written: the network's numbers as whole numbers of 16 bits (each layer its own scale), and `trained`: the games met
# in at least `min` decisions. Any other game is judged as the average game (the numbers of "a game not met", fitted
# by hiding one square's game in ten).
import sys, os, json, math, base64, datetime
import numpy as np, torch, torch.nn as nn

args = [a for a in sys.argv[1:] if not a.startswith('--')]
flags = dict(a[2:].split('=', 1) if '=' in a else (a[2:], '1') for a in sys.argv[1:] if a.startswith('--'))
if not args: sys.exit(__doc__ or 'usage: ai-judge-train.py <data.bin> ...')
seed = int(flags.get('seed', 0)); torch.manual_seed(seed); np.random.seed(seed)
if 'threads' in flags: torch.set_num_threads(int(flags['threads']))
REC, INNER, IN, GF = 160, 52, 16, 7
LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]]
D, H = int(flags.get('emb', 6)), int(flags.get('h', 12))

# the records, their games numbered by the first file's list (the others' by name)
WI = float(flags.get('wi', 0))
def whole(f, width):
    raw = np.fromfile(f, dtype=np.float32)
    return raw[:len(raw) // width * width].reshape(-1, width).copy()
types, parts, kparts = None, [], []
for fi, f in enumerate(args):
    side = json.load(open(f + '.json'))['types']
    r = whole(f, REC); r = r[r[:, 1] > 0]
    kin = whole(f + '.inner', INNER) if WI > 0 and os.path.exists(f + '.inner') else np.zeros((0, INNER), np.float32)
    if types is None: types = list(side)
    elif side != types:
        ix = {t: i for i, t in enumerate(types)}
        for t in side:
            if t not in ix: ix[t] = len(types); types.append(t)
        remap = np.array([ix[t] for t in side] + [-1], dtype=np.float32)
        tcol = r[:, 8:43:4]; r[:, 8:43:4] = np.where(tcol >= 0, remap[tcol.astype(np.int64)], -1)
        tcol = kin[:, 5:40:4]; kin[:, 5:40:4] = np.where(tcol >= 0, remap[tcol.astype(np.int64)], -1)
    parts.append(r); kparts.append(kin)
R = np.concatenate(parts); N, NT = len(R), len(types)
K = R[:, 2].astype(np.int64)
print('%d decisions, %.2f candidates each, %.1f playouts a candidate' % (N, K.mean(), R[:, 1].mean()))
phi = lambda x: np.log1p(np.minimum(x, 30.0)) / math.log(31.0)
si = np.repeat(np.arange(N), K); ki = np.concatenate([np.arange(k) for k in K])   # a row a (decision, candidate)

def build(si, ki):
    n = len(si); Rs = R[si]
    return as_rows(Rs[:, 7:43].reshape(n, 9, 4), Rs[:, 52:160].reshape(n, 9, 12)[np.arange(n), ki], Rs[:, 5], Rs[:, 2])
def build_inner(I):                                                              # (the choices kept from inside the playouts: one candidate each, its playout's result)
    x, t, op, g, y, sc = as_rows(I[:, 4:40].reshape(len(I), 9, 4), I[:, 40:52], I[:, 2], I[:, 1])
    return x, t, op, g, I[:, 0].astype(np.float32)
# A row a (decision, candidate): the nine squares' inputs, their games, which are open, the candidate's own numbers,
# its share of the playouts won, its plain score. board: (n, 9, 4); c: (n, 12); moves, cands: (n).
def as_rows(board, c, moves, cands):
    n = len(board)
    sq = c[:, 0].astype(np.int64); own = board[:, :, 0].astype(np.int64); typ = board[:, :, 1].astype(np.int64); a = board[:, :, 2]; b = board[:, :, 3]
    op = own == 0
    x = np.zeros((n, 9, IN), dtype=np.float32)
    x[:, :, 0] = op; x[:, :, 1] = own == 1; x[:, :, 2] = own == 2
    x[:, :, 3] = phi(a) * op; x[:, :, 4] = phi(b) * op; x[:, :, 5] = (a >= 99) * op; x[:, :, 6] = (b >= 99) * op
    i = np.arange(n)
    x[i, sq, 7] = 1; x[i, sq, 8] = c[:, 1]; x[i, sq, 9] = c[:, 2]; x[i, sq, 10] = phi(c[:, 4]); x[i, sq, 11] = phi(c[:, 5])
    kind = c[:, 3].astype(np.int64)
    for kk in (1, 2, 3, 4): x[i, sq, 11 + kk] = kind == kk
    g = np.stack([np.log1p(c[:, 6]) / 7.0, c[:, 7], np.log1p(np.maximum(c[:, 8], 0)) / 7.0, c[:, 9], c[:, 10], moves / 60.0, cands / 9.0], 1).astype(np.float32)
    return x, np.where(op, typ, NT), op.astype(np.float32), g, c[:, 11].astype(np.float32), c[:, 8].astype(np.float32)

class Net(nn.Module):
    def __init__(s):
        super().__init__()
        s.emb = nn.Embedding(NT + 1, D)                                          # (the last row: a game not met)
        s.f = nn.Sequential(nn.Linear(IN + D, 32), nn.ReLU(), nn.Linear(32, H), nn.ReLU())
        s.g = nn.Sequential(nn.Linear(3 * H, 32), nn.ReLU(), nn.Linear(32, 16), nn.ReLU())
        s.head = nn.Sequential(nn.Linear(32 + GF, 32), nn.ReLU(), nn.Linear(32, 1))
        s.li = torch.tensor(LINES)
    def forward(s, x, t, op, g, drop=0.0):
        if drop > 0: t = torch.where(torch.rand(t.shape) < drop, torch.full_like(t, NT), t)
        h = s.f(torch.cat([x, s.emb(t) * op.unsqueeze(-1)], -1))
        tri = h[:, s.li]
        l = (s.g(tri.reshape(tri.shape[0], 8, -1)) + s.g(tri.flip(2).reshape(tri.shape[0], 8, -1))) / 2
        return s.head(torch.cat([l.sum(1), l.max(1).values, g], -1)).squeeze(-1)

X, T, OP, G, Y, SC = [torch.from_numpy(v) for v in build(si, ki)]
SI = torch.from_numpy(si)
first = np.concatenate([[0], np.cumsum(K)[:-1]])
# held out: runs of 200 decisions of the file; where the records carry their match's number, one match in eight
# (and nothing kept from inside a held-out match's playouts is fitted: those playouts are what the check is made of)
blk = np.arange(N) // 200; held = np.random.default_rng(1).random(blk.max() + 1) < 0.125; vs = held[blk]
num = R[:, 4].astype(np.int64); vs = np.where(num > 0, num % 8 == 3, vs)
KIN = np.concatenate([k[k[:, 3].astype(np.int64) % 8 != 3] for k in kparts]) if sum(len(k) for k in kparts) else np.zeros((0, INNER), np.float32)
if len(KIN): print('%d choices kept from inside the playouts, %.3f of them won' % (len(KIN), KIN[:, 0].mean()))
tr_states, va_states = np.flatnonzero(~vs), np.flatnonzero(vs)
if float(flags.get('part', 1)) < 1: tr_states = np.random.default_rng(2).permutation(tr_states)[:int(len(tr_states) * float(flags['part']))]
rows_of = lambda states: torch.from_numpy(np.concatenate([np.arange(first[s], first[s] + K[s]) for s in states]))
net = Net()
EP, BS, lam, IB = int(flags.get('epochs', 30)), int(flags.get('bs', 256)), float(flags.get('lam', 10)), int(flags.get('ib', 2048))
opt = torch.optim.Adam(net.parameters(), lr=float(flags.get('lr', 2e-3)), weight_decay=1e-5)
sched = torch.optim.lr_scheduler.CosineAnnealingLR(opt, EP)

def check(states):
    if not len(states): return 0.0, 0.0, 0.0                                     # (a file too small to hold anything out)
    net.eval(); rows = rows_of(states)
    with torch.no_grad(): q = net(X[rows], T[rows], OP[rows], G[rows]).numpy()
    y, sc, pos, d, dif = Y[rows].numpy(), SC[rows].numpy(), 0, [], 0
    for s in states:
        k = K[s]; a = int(q[pos:pos + k].argmax()); b = int(sc[pos:pos + k].argmax())
        d.append(y[pos + a] - y[pos + b]); dif += a != b; pos += k
    d = np.array(d)
    return d.mean(), d.std() / math.sqrt(len(d)), dif / len(states)

print('fitting on %d decisions, %d held out' % (len(tr_states), len(va_states)))
for ep in range(EP):
    net.train(); perm = np.random.permutation(tr_states); tot = 0.0; nb = 0
    for k0 in range(0, len(perm), BS):
        rows = rows_of(perm[k0:k0 + BS])
        q = net(X[rows], T[rows], OP[rows], G[rows], drop=0.1); y = Y[rows]; p = torch.sigmoid(q)
        uniq, inv = torch.unique(SI[rows], return_inverse=True)
        cnt = torch.zeros(len(uniq)).index_add_(0, inv, torch.ones(len(rows)))
        pm = torch.zeros(len(uniq)).index_add_(0, inv, p) / cnt; ym = torch.zeros(len(uniq)).index_add_(0, inv, y) / cnt
        loss = nn.functional.binary_cross_entropy_with_logits(q, y) + lam * (((p - pm[inv]) - (y - ym[inv])) ** 2).mean()
        if len(KIN):
            xi, ti, oi, gi, yi = [torch.from_numpy(v) for v in build_inner(KIN[np.random.randint(0, len(KIN), IB)])]
            loss = loss + WI * nn.functional.binary_cross_entropy_with_logits(net(xi, ti, oi, gi, drop=0.1), yi)
        opt.zero_grad(); loss.backward(); opt.step(); tot += loss.item(); nb += 1
    sched.step()
    if ep % 5 == 4 or ep == EP - 1:
        m, se, dif = check(va_states)
        print('round %2d  loss %.4f  held out: its pick against the plain score\'s %+.4f a decision (+-%.4f), a different square in %.0f%%' % (ep + 1, tot / nb, m, se, 100 * dif), flush=True)

# the games it has met often enough
seen = np.zeros(NT + 1, dtype=np.int64)
tcol = R[:, 8:43:4].astype(np.int64); opn = R[:, 7:43:4] == 0
for j in range(9): np.add.at(seen, np.where(opn[:, j], tcol[:, j], NT), 1)                 # (the decisions tried out alone: a game's count is of those)
minimum = int(flags.get('min', 300))
trained = [t for i, t in enumerate(types) if seen[i] >= minimum]
print('%d games trained (in %d decisions or more); not trained: %s' % (len(trained), minimum, ', '.join(t for i, t in enumerate(types) if seen[i] < minimum) or 'none'))

sd = {k: v.numpy() for k, v in net.state_dict().items() if k != 'li'}
if 'json' in flags: json.dump({'types': types, 'trained': trained, 'D': D, 'H': H, 'w': {k: v.round(5).tolist() for k, v in sd.items()}}, open(flags['json'], 'w'))
def pack(a):                                                                     # a layer as 16-bit whole numbers: [rows, columns, what one step is worth, the numbers in base 64]
    a = np.atleast_2d(a).astype(np.float64); step = max(1e-12, np.abs(a).max() / 32767.0)
    return [a.shape[0], a.shape[1], float('%.6g' % step), base64.b64encode(np.round(a / step).astype('<i2').tobytes()).decode()]
m, se, dif = check(va_states)
data = {'v': 1, 'made': datetime.date.today().isoformat(), 'decisions': int(N), 'held': '%+.4f' % m, 'types': types, 'trained': trained, 'D': D, 'H': H, 't': {k: pack(v) for k, v in sd.items()}}
out = flags.get('out', 'src/core/judge-data.js')
open(out, 'w').write("// The trained judgment's numbers (core/judge.js; docs/ai.md): written by scripts/ai-judge-train.py, never by hand.\nexport const JUDGE = " + json.dumps(data, separators=(',', ':')) + ';\n')
print('written:', out)
