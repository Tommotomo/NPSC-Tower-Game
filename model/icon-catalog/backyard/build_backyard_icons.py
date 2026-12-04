"""뒤뜰(24 icon) 아이콘 묶음을 시트에서 잘라 32×32 PNG와 카탈로그로 만든다.

    python model/icon-catalog/backyard/build_backyard_icons.py

입력
  - source/icons-1~5.png : 원본 시트 (14열 × 8행 격자, 빈 칸 3개)
  - labels.json          : 칸마다 그림 설명(이름표 페이지에서 검토한 값)
출력
  - dist/assets/icon-db/backyard/<시트>-<행>-<열>.png   (32×32, 투명 배경, 가운데 정렬)
  - backyard_catalog.sqlite / .sql / .csv

그림은 원래 크기(1:1) 그대로 둔다. 32px보다 넓은 31개(시트 5 접시 요리 30개, 시트 2 스튜 냄비 1개)는
가장자리 4분의 1 안에서 바로 옆 줄과 가장 비슷한 세로줄을 지워 외곽선은 남긴 채 폭을 맞춘다.
"""
import csv, hashlib, json, os, sqlite3
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.normpath(os.path.join(HERE, '..', '..', '..'))
OUT = os.path.join(GAME, 'dist', 'assets', 'icon-db', 'backyard')
SIZE = 32


def col_cost(a, k):
    return int(np.abs(a[:, k].astype(int) - a[:, k + 1].astype(int)).sum())


def drop_col(a, side):
    w = a.shape[1]
    q = max(2, w // 4)
    rng = range(1, q) if side == 'L' else range(w - q, w - 2)
    k = min(rng, key=lambda k: col_cost(a, k))
    return np.delete(a, k, axis=1)


def to_square(a):
    side, trimmed = 'L', 0
    while a.shape[1] > SIZE:
        a = drop_col(a, side); trimmed += 1
        side = 'R' if side == 'L' else 'L'
    while a.shape[0] > SIZE:  # 현재 시트에는 없음: 같은 방식으로 가로줄을 지운다
        a = drop_col(a.transpose(1, 0, 2), side).transpose(1, 0, 2); trimmed += 1
    h, w = a.shape[:2]
    canvas = np.zeros((SIZE, SIZE, 4), np.uint8)
    canvas[(SIZE - h) // 2:(SIZE - h) // 2 + h, (SIZE - w) // 2:(SIZE - w) // 2 + w] = a
    return canvas, trimmed


def main():
    labels = json.load(open(os.path.join(HERE, 'labels.json'), encoding='utf-8'))
    sheets = {i: np.array(Image.open(os.path.join(HERE, 'source', f'icons-{i}.png')).convert('RGBA')) for i in range(1, 6)}
    os.makedirs(OUT, exist_ok=True)
    for f in os.listdir(OUT):
        if f.endswith('.png'): os.remove(os.path.join(OUT, f))
    rows = []
    for o in labels:
        a = sheets[o['sheet']][o['y']:o['y'] + o['h'], o['x']:o['x'] + o['w']]
        sq, trimmed = to_square(a)
        path = os.path.join(OUT, f"{o['id']}.png")
        Image.fromarray(sq).save(path, optimize=True)
        sha = hashlib.sha256(open(path, 'rb').read()).hexdigest()
        rows.append((o['id'], o['sheet'], o['row'], o['col'], f"backyard/{o['id']}.png", o['name'], o['category'], o['use'],
                     int(o['edited']), o['w'], o['h'], trimmed, sha))

    db_path = os.path.join(HERE, 'backyard_catalog.sqlite')
    if os.path.exists(db_path): os.remove(db_path)
    con = sqlite3.connect(db_path)
    con.executescript("""
    CREATE TABLE backyard_icon (
        id          TEXT PRIMARY KEY,          -- '<시트>-<행>-<열>' 예: '1-03-05'
        sheet       INTEGER NOT NULL,
        row         INTEGER NOT NULL,
        col         INTEGER NOT NULL,
        path        TEXT NOT NULL UNIQUE,      -- assets/icon-db 기준
        name_ko     TEXT NOT NULL,             -- 그림 설명 (게임 아이템 이름 아님)
        category    TEXT NOT NULL,
        use         TEXT NOT NULL,             -- 연구 / 요리 / 미정
        hand_edited INTEGER NOT NULL,          -- 이름표 페이지에서 직접 고친 칸
        src_w       INTEGER NOT NULL,          -- 원본 그림 폭
        src_h       INTEGER NOT NULL,
        trimmed_px  INTEGER NOT NULL,          -- 32px에 맞추느라 지운 줄 수
        sha256      TEXT NOT NULL
    ) STRICT;
    -- 게임 아이템·퀘스트가 어떤 그림을 쓰는지는 따로 둔다 (한 그림을 여러 아이템이 써도 됨)
    CREATE TABLE backyard_usage (
        icon_id   TEXT NOT NULL REFERENCES backyard_icon(id),
        target    TEXT NOT NULL,               -- 'item' | 'quest-rule' ...
        key       TEXT NOT NULL,               -- 아이템 이름 또는 규칙
        note      TEXT NOT NULL DEFAULT '',
        PRIMARY KEY (icon_id, target, key)
    ) STRICT;
    """)
    con.executemany('INSERT INTO backyard_icon VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)', rows)
    con.commit()
    with open(os.path.join(HERE, 'backyard_catalog.sql'), 'w', encoding='utf-8') as fh:
        fh.write('-- 뒤뜰 아이콘 카탈로그. build_backyard_icons.py 로 생성\nBEGIN;\n')
        for line in con.iterdump():
            if line not in ('BEGIN TRANSACTION;', 'COMMIT;'): fh.write(line + '\n')
        fh.write('COMMIT;\n')
    cur = con.execute('SELECT id, path, name_ko, category, use, hand_edited, src_w, src_h, trimmed_px FROM backyard_icon ORDER BY sheet, row, col')
    with open(os.path.join(HERE, 'backyard_catalog.csv'), 'w', newline='', encoding='utf-8-sig') as fh:
        w = csv.writer(fh); w.writerow([d[0] for d in cur.description]); w.writerows(cur)
    print(len(rows), 'icons,', sum(1 for r in rows if r[11]), 'trimmed')
    con.close()


if __name__ == '__main__':
    main()
