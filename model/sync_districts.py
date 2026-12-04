"""바깥 마을의 구역을 설계 모형(SQL)에서 읽어 게임 데이터로 옮긴다.

사용법: python3 model/sync_districts.py [--check]
--check 는 파일을 쓰지 않고 dist/game/district-data.js 가 최신인지만 확인한다.
"""
import json
import sqlite3
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
MODEL = ROOT / 'model'
TARGET = ROOT / 'dist' / 'game' / 'district-data.js'

db = sqlite3.connect(':memory:')
for script in sorted(MODEL.glob('[0-9][0-9]_*.sql')):
    db.executescript(script.read_text())

residents = {}
for district_id, role in db.execute(
        'SELECT district_id, role FROM world_resident WHERE district_id IS NOT NULL ORDER BY town_id, ordinal'):
    residents.setdefault(district_id, []).append(role)

districts = []
for row in db.execute('''SELECT id, town_id, ordinal, name, label, description, daily_life, people, scene_seed, suggestion
                         FROM world_district ORDER BY town_id, ordinal'''):
    district_id, town, ordinal, name, label, description, daily_life, people, scene_seed, suggestion = row
    districts.append({
        'id': district_id, 'town': town, 'ordinal': ordinal, 'name': name, 'label': label,
        'description': description, 'dailyLife': daily_life, 'people': people,
        'sceneSeed': scene_seed, 'suggestion': suggestion, 'residents': residents.get(district_id, []),
    })

if not districts:
    raise SystemExit('설계 모형에서 구역을 찾지 못했어.')

output = ('// Generated from model/*.sql (world_district, world_resident) by model/sync_districts.py.\n'
          '// 손으로 고치지 말고 SQL을 고친 뒤 다시 만든다.\n'
          'export const DISTRICTS = Object.freeze(' + json.dumps(districts, ensure_ascii=False, indent=2) + '.map(d => Object.freeze(d)));\n')

if '--check' in sys.argv:
    if not TARGET.exists() or TARGET.read_text() != output:
        raise SystemExit('district-data.js 가 설계 모형과 다르다. python3 model/sync_districts.py 를 실행해 줘.')
    print(f'구역 {len(districts)}곳 · 최신')
else:
    TARGET.write_text(output)
    print(f'구역 {len(districts)}곳을 {TARGET.relative_to(ROOT)} 에 썼다.')
