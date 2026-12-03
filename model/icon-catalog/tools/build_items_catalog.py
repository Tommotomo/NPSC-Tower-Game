"""Build the items/ icon catalog (SQLite + SQL dump + CSV + viewer data).

Run from anywhere:
    python model/icon-catalog/tools/build_items_catalog.py [--game ROOT] [--atlas ROOT] [--out DIR]

Inputs
  - annotations.py : 사람이 그림을 보고 기록한 판독 결과 (이 파일을 고치면 DB가 갱신됨)
  - review.py      : 코드 사용처 대조 검토 결과
  - <game>/dist/assets/icon-db/items/*.png, <game>/dist/game/icon-db.js, weapon-stock-art.js
  - <game>/model/02_asset_seed.sql (기존 라벨)
  - <atlas>/dist/atlas-job-icons.js (있을 때만)
"""
import argparse, csv, hashlib, json, os, re, sqlite3, sys, collections
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from annotations import ROWS
from review import REVIEW

ap = argparse.ArgumentParser()
ap.add_argument('--game', default=os.path.normpath(os.path.join(HERE, '..', '..', '..')))
ap.add_argument('--atlas', default=None)
ap.add_argument('--out', default=os.path.normpath(os.path.join(HERE, '..')))
args = ap.parse_args()
game = args.game
atlas = args.atlas or os.path.normpath(os.path.join(game, '..', '..', 'NPSC-Tower-Atlas', 'NPSC-Tower-Atlas'))
items_dir = os.path.join(game, 'dist', 'assets', 'icon-db', 'items')
out_dir = args.out
os.makedirs(out_dir, exist_ok=True)

# ---------- code usage
sources = {
    'game/icon-db.js': os.path.join(game, 'dist', 'game', 'icon-db.js'),
    'game/weapon-stock-art.js': os.path.join(game, 'dist', 'game', 'weapon-stock-art.js'),
    'atlas/atlas-job-icons.js': os.path.join(atlas, 'dist', 'atlas-job-icons.js'),
}
REF = re.compile(r'(?:itemImg|item)\((\d+)\)')
usage = collections.defaultdict(list)
for fname, path in sources.items():
    if not os.path.exists(path):
        print('skip (not found):', path); continue
    section = ''
    for ln, line in enumerate(open(path, encoding='utf-8'), 1):
        st = line.strip()
        m = re.match(r'(?:export )?const (\w+)\s*=', st)
        if m: section = m.group(1)
        nums = REF.findall(line)
        if not nums: continue
        rm = re.match(r"\s*\[\s*(/.+?/u)\s*,", line)
        km = (re.match(r"\s*\[\s*'([^']+)'", line) or re.match(r"\s*'([^']+)'\s*:", line)
              or re.match(r"\s*(\w+)\s*:", line))
        if rm: key, kind = rm.group(1), 'rule'
        elif km: key, kind = km.group(1), 'name'
        else: key, kind = st[:60], 'other'
        for pos, n in enumerate(nums):
            usage[n].append(dict(file=fname, line=ln, section=section, kind=kind, key=key,
                                 pool_size=len(nums), pool_pos=pos))

# ---------- legacy labels from model/02_asset_seed.sql
seed = {}
seed_sql = os.path.join(game, 'model', '02_asset_seed.sql')
if os.path.exists(seed_sql):
    for m in re.finditer(r"VALUES \('items/item(\d+)','items/item\d+\.png','icon','([^']*)','([^']*)'",
                         open(seed_sql, encoding='utf-8').read()):
        seed[m.group(1)] = [m.group(2), m.group(3)]

SCHEMA = """
PRAGMA foreign_keys = ON;
CREATE TABLE item_icon (
    id            TEXT PRIMARY KEY,              -- 'item1'
    num           INTEGER NOT NULL UNIQUE,       -- 1
    path          TEXT NOT NULL UNIQUE,          -- 'items/item1.png' (assets/icon-db 기준)
    name_ko       TEXT NOT NULL,                 -- 실제 그림에 대한 이름
    name_en       TEXT NOT NULL,
    category      TEXT NOT NULL,                 -- 대분류
    subcategory   TEXT NOT NULL,                 -- 소분류
    variant       TEXT NOT NULL,                 -- 재질·색 변형
    confidence    TEXT NOT NULL CHECK (confidence IN ('high','medium','low')),
    note          TEXT NOT NULL DEFAULT '',
    silhouette_group TEXT,                       -- 같은 외곽선(색만 다른 변형) 묶음
    legacy_label  TEXT,                          -- model/02_asset_seed.sql 의 기존 label
    legacy_group  TEXT,                          -- 기존 group_name
    sha256        TEXT NOT NULL,
    width         INTEGER NOT NULL,
    height        INTEGER NOT NULL,
    opaque_px     INTEGER NOT NULL,
    color_count   INTEGER NOT NULL
) STRICT;
CREATE INDEX item_icon_category ON item_icon(category, subcategory);

-- 게임/아틀라스 코드가 이 아이콘을 참조하는 모든 위치
CREATE TABLE icon_usage (
    icon_id    TEXT NOT NULL REFERENCES item_icon(id),
    source     TEXT NOT NULL,                    -- 'game/icon-db.js' 등
    line       INTEGER NOT NULL,
    section    TEXT NOT NULL,                    -- EXACT_ITEM_ICONS, ITEMS_SEMANTIC_RULES ...
    kind       TEXT NOT NULL CHECK (kind IN ('name','rule','other')),
    match_key  TEXT NOT NULL,                    -- 아이템명, 정규식, 하위분류 이름
    pool_size  INTEGER NOT NULL,                 -- 같은 줄 후보 수 (1이면 고정 매핑)
    pool_pos   INTEGER NOT NULL,
    PRIMARY KEY (icon_id, source, line, pool_pos)
) STRICT;

-- 그림과 사용 이름을 대조한 검토 결과 (명백히 어긋나거나 부정확한 것만 기록)
CREATE TABLE usage_review (
    icon_id    TEXT NOT NULL REFERENCES item_icon(id),
    match_key  TEXT NOT NULL,
    verdict    TEXT NOT NULL CHECK (verdict IN ('mismatch','weak')),
    note       TEXT NOT NULL,
    suggested  TEXT NOT NULL DEFAULT '',         -- 'item442,item432' 대체 후보
    usage_rows INTEGER NOT NULL,                 -- 이 검토가 가리키는 icon_usage 행 수 (현재 코드 기준)
    status     TEXT NOT NULL CHECK (status IN ('open','fixed')),  -- 코드에서 해당 사용이 사라졌으면 fixed
    PRIMARY KEY (icon_id, match_key)
) STRICT;

CREATE VIEW v_icon_summary AS
SELECT i.id, i.name_ko, i.category, i.subcategory, i.confidence,
       COUNT(u.icon_id) AS usage_count,
       COUNT(DISTINCT u.match_key) AS distinct_keys,
       (SELECT COUNT(*) FROM usage_review r WHERE r.icon_id = i.id AND r.verdict = 'mismatch' AND r.status = 'open') AS mismatches,
       (SELECT COUNT(*) FROM usage_review r WHERE r.icon_id = i.id AND r.verdict = 'weak' AND r.status = 'open') AS weak_matches
FROM item_icon i LEFT JOIN icon_usage u ON u.icon_id = i.id
GROUP BY i.id;

-- 한 아이콘이 서로 다른 고정 아이템명에 쓰이는 경우 (게임 내 중복 사용)
CREATE VIEW v_shared_exact AS
SELECT u.icon_id, i.name_ko, COUNT(DISTINCT u.match_key) AS names,
       GROUP_CONCAT(DISTINCT u.match_key) AS item_names
FROM icon_usage u JOIN item_icon i ON i.id = u.icon_id
WHERE u.kind = 'name' AND u.section IN ('EXACT_ITEM_ICONS','EXACT_WEAPON_ICONS','WEAPON_STOCK_ART')
GROUP BY u.icon_id HAVING names > 1;

CREATE VIEW v_unused AS
SELECT i.* FROM item_icon i WHERE NOT EXISTS (SELECT 1 FROM icon_usage u WHERE u.icon_id = i.id);

CREATE VIEW v_review AS
SELECT r.status, r.verdict, r.icon_id, i.name_ko AS drawn_as, r.match_key AS used_for, r.note, r.suggested, r.usage_rows
FROM usage_review r JOIN item_icon i ON i.id = r.icon_id
ORDER BY r.status DESC, r.verdict, CAST(substr(r.icon_id, 5) AS INTEGER);
"""

# ---------- pixel facts & silhouette groups
facts, sil = {}, collections.defaultdict(list)
for n in range(1, 678):
    p = os.path.join(items_dir, f'item{n}.png')
    raw = open(p, 'rb').read()
    im = Image.open(p).convert('RGBA')
    px = [tuple(im.getpixel((x, y))) for y in range(im.height) for x in range(im.width)]
    opaque = [c for c in px if c[3] > 0]
    mask = bytes(1 if c[3] > 0 else 0 for c in px)
    sil[hashlib.sha1(mask).hexdigest()].append(n)
    facts[n] = dict(sha256=hashlib.sha256(raw).hexdigest(), w=im.width, h=im.height,
                    opaque=len(opaque), colors=len({c[:3] for c in opaque}))
sil_of = {}
for nums in sil.values():
    if len(nums) > 1:
        g = f'sil-{min(nums)}'
        for n in nums: sil_of[n] = g

# ---------- rows
icons = []
for r in sorted(ROWS, key=lambda s: int(s.split('|')[0])):
    n, ko, en, cat, sub, var, conf, note = r.split('|')
    n = int(n); f = facts[n]; lg = seed.get(str(n), [None, None])
    icons.append((f'item{n}', n, f'items/item{n}.png', ko, en, cat, sub, var, conf, note, sil_of.get(n),
                  lg[0], lg[1], f['sha256'], f['w'], f['h'], f['opaque'], f['colors']))
assert len(icons) == 677

uses = []
for k, lst in usage.items():
    for u in lst:
        uses.append((f'item{k}', u['file'], u['line'], u['section'] or '', u['kind'], u['key'], u['pool_size'], u['pool_pos']))

def norm(s):
    return s.replace('\\\\', '\\')

reviews = []
for n, key, verdict, note, sugg in REVIEW:
    icon = f'item{n}'
    probe = 'if (!quest' if key == 'resolveQuestIcon 기본값' else norm(key)
    rows = [u for u in uses if u[0] == icon and probe in u[5]]
    reviews.append((icon, key, verdict, note, ','.join(f'item{s}' for s in sugg), len(rows), 'open' if rows else 'fixed'))

# ---------- write sqlite
db_path = os.path.join(out_dir, 'items_catalog.sqlite')
if os.path.exists(db_path): os.remove(db_path)
con = sqlite3.connect(db_path)
con.executescript(SCHEMA)
con.executemany('INSERT INTO item_icon VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)', icons)
con.executemany('INSERT OR IGNORE INTO icon_usage VALUES (?,?,?,?,?,?,?,?)', uses)
con.executemany('INSERT INTO usage_review VALUES (?,?,?,?,?,?,?)', reviews)
con.commit()

# ---------- SQL dump (diff-friendly) and CSVs (Excel-friendly)
with open(os.path.join(out_dir, 'items_catalog.sql'), 'w', encoding='utf-8') as fh:
    fh.write('-- items/ 아이콘 판독 카탈로그. build_items_catalog.py 로 생성\nBEGIN;\n')
    for line in con.iterdump():
        if line in ('BEGIN TRANSACTION;', 'COMMIT;'): continue
        fh.write(line + '\n')
    fh.write('COMMIT;\n')

def dump_csv(name, query):
    cur = con.execute(query)
    with open(os.path.join(out_dir, name), 'w', newline='', encoding='utf-8-sig') as fh:
        w = csv.writer(fh); w.writerow([d[0] for d in cur.description]); w.writerows(cur)

dump_csv('items_catalog.csv', """
SELECT i.id, i.path, i.name_ko, i.name_en, i.category, i.subcategory, i.variant, i.confidence, i.note,
       i.silhouette_group, i.legacy_label, i.legacy_group, s.usage_count, s.distinct_keys, s.mismatches, s.weak_matches
FROM item_icon i JOIN v_icon_summary s ON s.id = i.id ORDER BY i.num""")
dump_csv('items_usage_review.csv', 'SELECT * FROM v_review')
dump_csv('items_usage.csv', """
SELECT u.icon_id, i.name_ko AS drawn_as, u.source, u.line, u.section, u.kind, u.match_key, u.pool_size
FROM icon_usage u JOIN item_icon i ON i.id = u.icon_id ORDER BY i.num, u.source, u.line""")

# ---------- viewer data (catalog.html reads this)
view = []
rev = collections.defaultdict(list)
for r in con.execute('SELECT icon_id, match_key, verdict, note, suggested, status FROM usage_review'):
    rev[r[0]].append(dict(key=r[1], verdict=r[2], note=r[3], suggested=r[4], status=r[5]))
use = collections.defaultdict(list)
for r in con.execute('SELECT icon_id, source, line, match_key FROM icon_usage ORDER BY source, line'):
    use[r[0]].append(f"{r[1]}:{r[2]}  {r[3]}")
for r in con.execute('SELECT id, num, name_ko, name_en, category, subcategory, variant, confidence, note, silhouette_group, legacy_label FROM item_icon ORDER BY num'):
    view.append(dict(id=r[0], num=r[1], ko=r[2], en=r[3], cat=r[4], sub=r[5], var=r[6], conf=r[7], note=r[8],
                     sil=r[9], legacy=r[10], uses=use.get(r[0], []), review=rev.get(r[0], [])))
with open(os.path.join(out_dir, 'catalog-data.js'), 'w', encoding='utf-8') as fh:
    fh.write('window.ITEM_CATALOG = ' + json.dumps(view, ensure_ascii=False) + ';\n')

q = lambda s: con.execute(s).fetchone()[0]
stats = dict(
    icons=q('SELECT COUNT(*) FROM item_icon'),
    used=q('SELECT COUNT(DISTINCT icon_id) FROM icon_usage'),
    usage_rows=q('SELECT COUNT(*) FROM icon_usage'),
    mismatch=q("SELECT COUNT(*) FROM usage_review WHERE verdict='mismatch'"),
    weak=q("SELECT COUNT(*) FROM usage_review WHERE verdict='weak'"),
    mismatch_open=q("SELECT COUNT(*) FROM usage_review WHERE verdict='mismatch' AND status='open'"),
    weak_open=q("SELECT COUNT(*) FROM usage_review WHERE verdict='weak' AND status='open'"),
    mismatch_open_icons=q("SELECT COUNT(DISTINCT icon_id) FROM usage_review WHERE verdict='mismatch' AND status='open'"),
    shared_exact=q('SELECT COUNT(*) FROM v_shared_exact'),
    low_conf=q("SELECT COUNT(*) FROM item_icon WHERE confidence='low'"),
    silhouette_groups=len({g for g in sil_of.values()}),
)
print(json.dumps(stats, ensure_ascii=False))
print(con.execute("SELECT category, COUNT(*) FROM item_icon GROUP BY category ORDER BY 2 DESC").fetchall())
con.close()
