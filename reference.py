"""Independent scoring oracle. Run from this directory with assertions enabled."""
from copy import deepcopy
from fractions import Fraction
import json
from pathlib import Path
from random import Random
import subprocess

SHOTS = (0, 1, 2, 3, 4, 6)
SEED = 481923
ROOT = Path(__file__).resolve().parent


def audit_input(j):
    assert set(j) == {'us', 'rival', 'playing', 'quota', 'first', 'balls', 'runs'}
    assert type(j['playing']) is bool
    for key, lo, hi in [('quota', 1, 300), ('first', 0, 1800),
                        ('balls', 0, j['quota']-1), ('runs', 0, j['first'])]:
        assert type(j[key]) is int and lo <= j[key] <= hi
    for name in ('us', 'rival'):
        a = j[name]
        assert type(a) is list and len(a) == 4
        assert all(type(x) is int and i % 2 <= x <= 10**6 for i, x in enumerate(a))


def rates(j, score, ball):
    f, b, a, d = j['us']
    us = Fraction(6*(f+score), b+ball) - Fraction(6*(a+j['first']), d+j['quota'])
    f, b, a, d = j['rival']
    if j['playing']:
        f += j['first']
        b += j['quota']
        a += score
        d += ball
    rival = Fraction(6*f, b) - Fraction(6*a, d)
    return us, rival


def rate_strings(pair):
    if pair is None:
        return None
    x, y = pair
    return {k: f'{v.numerator}/{v.denominator}'
            for k, v in [('us', x), ('rival', y), ('gap', x-y)]}


def scans(j):
    for score in range(j['first']+1, j['first']+7):
        pairs = [rates(j, score, t) for t in range(1, j['quota']+1)]
        valid = [t for t, (x, y) in enumerate(pairs, 1) if x > y]
        assert valid == list(range(1, len(valid)+1))
        d = len(valid)
        yield dict(score=score, deadline=d or None,
                   edge=rate_strings(pairs[d-1] if d else None),
                   after=rate_strings(pairs[d] if d < j['quota'] else None))


# Bucket values are (sequence count, minimum sixes, earliest ball, latest ball).
def add(bucket, key, value):
    if key not in bucket:
        bucket[key] = value
        return
    n, s, a, b = bucket[key]
    m, t, c, d = value
    bucket[key] = n+m, min(s, t), min(a, c), max(b, d)


def brute(j, limits):
    """Try every continuation until a win or exhaustion. No state merging."""
    rows, choices = {}, {}
    target = j['first'] + 1

    def walk(total, used, moves):
        if used == j['quota']:
            return
        for shot in SHOTS:
            score = total + shot
            if score > target and shot < 4:
                continue  # The batters stop running as soon as they win.
            line = moves + (shot,)
            if score < target:
                walk(score, used+1, line)
            elif used+1 <= limits[score]:
                value = 1, line.count(6), used+1, used+1
                add(rows, score, value)
                add(choices, line[0], value)

    walk(j['runs'], j['balls'], ())
    return rows, choices


def backwards(j, limits):
    """Start with a winning total and undo one shot at a time.

    For each candidate finish score, suffix maps unfinished totals to statistics
    over every path to that score. Insert a fresh terminal state for each legal
    finish time. Every reversal keeps the preceding score below the target.
    """
    rows, choices = {}, {}
    for end, limit in limits.items():
        suffix = {}
        for ball in range(limit, j['balls'], -1):
            suffix[end] = (1, 0, ball, ball)
            before = {}
            cap = min(j['first'], j['runs'] + 6*(ball-1-j['balls']))
            for score, (count, six, early, late) in suffix.items():
                for shot in SHOTS:
                    previous = score - shot
                    if previous < j['runs'] or previous > cap:
                        continue
                    if score > j['first']+1 and shot not in (4, 6):
                        continue
                    v = count, six + (shot == 6), early, late
                    add(before, previous, v)
                    if ball == j['balls']+1:
                        add(choices, shot, v)
            suffix = before
        if j['runs'] in suffix:
            rows[end] = suffix[j['runs']]
    return rows, choices


def same(actual, expected):
    # Prevent bool/int and float/int substitutions in decoded JSON.
    assert json.dumps(actual, sort_keys=True) == json.dumps(expected, sort_keys=True), (
        actual, expected)


def metrics(bucket, interval=False):
    n, s, a, b = bucket or (0, None, None, None)
    out = dict(ways=str(n), minSix=s, latest=b)
    if interval:
        out['earliest'] = a
    return out


def replay(j, line, end, bucket):
    if bucket is None:
        assert line is None
        return
    assert type(line) is list and line
    _, six, _, last = bucket
    assert len(line) + j['balls'] == last and line.count(6) == six
    score = j['runs']
    for shot in line:
        assert score <= j['first']  # The game had not already ended.
        assert type(shot) is int and shot in SHOTS
        score += shot
    assert score == end and (score == j['first']+1 or line[-1] in (4, 6))
    x, y = rates(j, end, last)
    assert x > y


def check(report):
    """Check every field of a complete solve() result for its embedded job."""
    if not __debug__:
        raise RuntimeError('Enable assertions to check reports')
    j = report['job']
    audit_input(j)
    rows = list(scans(j))
    limits = {r['score']: r['deadline'] or 0 for r in rows}
    outcomes, choices = backwards(j, limits)
    if j['quota'] - j['balls'] <= 5:
        assert (outcomes, choices) == brute(j, limits)

    assert type(report['rows']) is list and len(report['rows']) == 6
    union = {}
    for row, actual in zip(rows, report['rows'], strict=True):
        score = row['score']
        bucket = outcomes.get(score)
        replay(j, actual['witness'], score, bucket)
        row.update(metrics(bucket, True), witness=actual['witness'])
        if bucket:
            add(union, 'all', bucket)

    best = min(outcomes, key=lambda k: (outcomes[k][1], -outcomes[k][3], k),
               default=None)
    replay(j, report['witness'], best, outcomes.get(best))
    leads = [dict(shot=s, **metrics(choices.get(s))) for s in SHOTS]
    overall = metrics(union.get('all'))
    assert sum(int(r['ways']) for r in leads) == int(overall['ways'])
    same(report, dict(job=j, rows=rows, next=leads, witness=report['witness'], **overall))
    return True


def cases():
    rng = Random(SEED)
    for file in ('club', 'cup'):
        yield json.loads((ROOT/'examples'/f'{file}.json').read_text())
    for playing in (False, True):
        for remaining in range(1, 6):
            # All deficits up to 6 per ball, plus one unattainable target.
            for runs_needed in range(1, 6*remaining+2):
                yield dict(us=[0, 1, 0, 1], rival=[0, 1, 0, 1], playing=playing,
                           first=runs_needed-1, runs=0, balls=0, quota=remaining)

        # An exact rate tie on the final ball with an unchanged rival.
        yield dict(us=[0, 6, 1, 6], rival=[0, 6, 0, 6], playing=playing,
                   first=11, runs=6, balls=2, quota=6)
        # Boundaries, maximal ledgers and long exact integer counts.
        yield dict(us=[10**6, 1, 0, 10**6], rival=[0, 10**6, 10**6, 1],
                   playing=playing, first=1799, runs=0, balls=0, quota=300)
        yield dict(us=[10**6, 10**6, 0, 10**6], rival=[1, 10**6, 1, 10**6],
                   playing=playing, first=145, runs=0, balls=0, quota=300)

    for max_left, n in [(5, 150), (24, 200), (60, 60)]:
        for _ in range(n):
            left = rng.randint(1, max_left)
            quota = rng.randint(left, 120)
            first = rng.randint(0, 2*quota)
            runs = max(0, first-rng.randint(0, 6*left))
            teams = []
            for i in range(2):
                b, d = rng.randint(40, 300), rng.randint(40, 300)
                teams.append([rng.randint(b//2, 2*b), b, rng.randint(d//2, 2*d), d])
            yield dict(us=teams[0], rival=teams[1], playing=rng.choice((True, False)),
                       first=first, quota=quota, runs=runs, balls=quota-left)


def corruptions(base):
    """Each mutation targets a different failure, including invalid witness play."""
    for path, replacement in [
        (('ways',), '0'), (('minSix',), 1), (('latest',), None),
        (('next', 0, 'ways'), '1'), (('next', 1, 'minSix'), None),
        (('next', 3, 'shot'), 4), (('next', 0, 'latest'), 0),
        (('rows', 0, 'ways'), 1), (('rows', 0, 'earliest'), 0),
        (('rows', 0, 'edge', 'gap'), '0/1'),
        (('rows', 0, 'deadline'), None), (('rows', 0, 'after'), {}),
        (('rows', 0, 'witness'), [True]), (('rows', 0, 'witness'), [5]),
        (('rows', 0, 'score'), 0), (('witness',), [1, 0]),
        (('witness',), [4]), (('witness',), [2])
    ]:
        bad = deepcopy(base)
        current = bad
        for key in path[:-1]:
            current = current[key]
        current[path[-1]] = replacement
        yield bad


def main():
    jobs = list(cases())
    source = """
        import {readFileSync} from 'node:fs'
        import {solve} from './core.mjs'
        for (const job of JSON.parse(readFileSync(0,'utf8')))
            console.log(JSON.stringify(solve(job)))
    """
    output = subprocess.run(['node', '--input-type=module', '-e', source],
                            input=json.dumps(jobs), cwd=ROOT, text=True,
                            capture_output=True, check=True).stdout.splitlines()
    reports = list(map(json.loads, output))
    short = empty = boundary = tied = 0
    for j, report in zip(jobs, reports, strict=True):
        same(report['job'], j)
        try:
            check(report)
        except AssertionError:
            print('Failing job', json.dumps(j))
            raise
        short += j['quota']-j['balls'] <= 5
        empty += report['ways'] == '0'
        boundary += report['ways'] != '0' and report['rows'][0]['ways'] == '0'
        tied += any(r['after'] and r['after']['gap'] == '0/1' for r in report['rows'])
    assert 0 < empty < len(jobs) and boundary and tied
    broken = 0
    # First exhaustive case needs a single run with just one ball left.
    assert reports[2]['witness'] == [1]
    for bad in corruptions(reports[2]):
        try:
            check(bad)
        except AssertionError:
            broken += 1
        else:
            raise AssertionError('Corruption went undetected')
    print(f'PASS seed {SEED}, {len(jobs)} reverse DP checks, {short} also exhaustive')
    print(f'{empty} infeasible, {boundary} require overshoot, {tied} with a tied '
          f'rate after a cutoff, {broken} corruptions caught')


if __name__ == '__main__':
    main()
