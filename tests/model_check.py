"""SQLite 연습층 이행 검수. 인자로 파일을 주면 읽기 전용 복사본에서 기존 데이터도 대조한다."""
import json
import sqlite3
import sys
from pathlib import Path

MODEL = Path(__file__).resolve().parents[1] / 'model'
db = sqlite3.connect(':memory:')
if len(sys.argv) > 1:
    source = sqlite3.connect(Path(sys.argv[1]).resolve().as_uri() + '?mode=ro', uri=True)
    source.backup(db)
    source.close()
else:
    for script in ('01_asset_schema.sql', '02_asset_seed.sql'):
        db.executescript((MODEL / script).read_text())
db.execute('PRAGMA foreign_keys=ON')

def value(query, params=()):
    return db.execute(query, params).fetchone()[0]

def must_reject(query, params=()):
    try:
        db.execute(query, params)
    except sqlite3.IntegrityError:
        return
    raise AssertionError(f'Expected a constraint violation for {query!r}')

# Include a pre-migration save with a real item and learned skill.
db.execute("INSERT INTO save_game VALUES ('legacy-model-test')")
db.execute("INSERT INTO inventory VALUES ('legacy-model-test','item.potion.01',3)")
db.execute("INSERT INTO learned_skill VALUES ('legacy-model-test','skill.heal')")
db.commit()
base = {name:list(db.execute('SELECT * FROM '+name+' ORDER BY rowid'))
        for name in ('pack','source_file','asset','atlas_location','game_definition','save_game','inventory','learned_skill')}
db.executescript((MODEL/'03_training.sql').read_text())
for name, rows in base.items():
    assert list(db.execute('SELECT * FROM '+name+' ORDER BY rowid'))==rows
assert value('SELECT count(*) FROM training_progress')==0

# Simulate a new profile and a separate editable preset in the migrated DB.
for slot,pc,preset,ability,biotype in [
    ('simulation-A','신규 등반자',None,'비각성','알파'),
    ('simulation-B','연우진','yeon-woojin','비각성','오메가 · 강도 9'),
]:
    db.execute('INSERT INTO save_game VALUES (?)',(slot,))
    db.execute('INSERT INTO save_character (save_id,player_id,name,preset_id,ability,biotype) VALUES (?,?,?,?,?,?)',
               (slot,'character-'+slot,pc,preset,ability,biotype))
    db.execute("INSERT INTO training_progress (save_id,created_at,updated_at) VALUES (?,'2026-11-30T00:00:00Z','2026-11-30T00:00:00Z')",(slot,))
sid='simulation-A'
assert value('SELECT count(*) FROM training_discovery WHERE save_id=?',(sid,))==3
assert list(db.execute('SELECT place_id FROM training_visit WHERE save_id=?',(sid,)))==[('hall',)]
ui={'screen':'scene','draft':'태엽새를 살펴본다.','target':'gate','mapPick':'prep','scrollTop':80,'cursorStart':3,'cursorEnd':3}
db.execute('INSERT INTO training_view VALUES (?,?)',(sid,json.dumps(ui,ensure_ascii=False)))
assert json.loads(value('SELECT ui FROM training_view WHERE save_id=?',(sid,)))==ui
db.execute("UPDATE training_progress SET place_id='prep',turn=1 WHERE save_id=?",(sid,))
must_reject("UPDATE training_progress SET place_id='gate' WHERE save_id=?",(sid,))
db.execute("UPDATE training_progress SET turn=2,prepared=1 WHERE save_id=?",(sid,))
db.execute("UPDATE training_progress SET place_id='hall',turn=3 WHERE save_id=?",(sid,))
db.execute("UPDATE training_progress SET place_id='gate',turn=4 WHERE save_id=?",(sid,))
assert [r[0] for r in db.execute('SELECT place_id FROM training_visit WHERE save_id=? ORDER BY ordinal',(sid,))]==['hall','prep','gate']
db.execute('INSERT INTO training_event VALUES (?,?,?,?)',(sid,'act-5',5,'gate'))
must_reject('INSERT INTO training_event VALUES (?,?,?,?)',(sid,'act-other',5,'gate'))
must_reject('INSERT INTO training_reward (save_id,event_id) VALUES (?,?)',(sid,'act-5'))
db.execute('INSERT INTO training_log VALUES (?,?,?,?,?,?,?,?)',(sid,0,'line-5','act-5','roll','1d6 + 1','gate',json.dumps({'die':3,'bonus':1,'total':4,'difficulty':4,'success':True})))
db.execute('INSERT INTO training_reward (save_id,event_id) VALUES (?,?)',(sid,'act-5'))
must_reject('INSERT INTO training_reward (save_id,event_id) VALUES (?,?)',(sid,'act-5'))
assert value("SELECT quantity FROM inventory WHERE save_id=? AND definition_id='item.potion.01'",(sid,))==1
assert value("SELECT quantity FROM inventory WHERE save_id='legacy-model-test'")==3
assert db.execute('PRAGMA foreign_key_check').fetchall()==[]
assert value('PRAGMA integrity_check')=='ok'

# Apply the economy migration to saves with an existing reward, a fresh preset,
# and an inventory-only legacy slot. It must not award or replace anything.
old_items = list(db.execute('SELECT * FROM inventory ORDER BY save_id,definition_id'))
old_definitions = list(db.execute('SELECT * FROM game_definition ORDER BY id'))
db.executescript((MODEL/'04_field_kit.sql').read_text())
assert all(db.execute('SELECT * FROM game_definition WHERE id=?',(row[0],)).fetchone() == row
           for row in old_definitions)
assert list(db.execute('SELECT * FROM inventory ORDER BY save_id,definition_id')) == old_items
assert list(db.execute('SELECT save_id,revision,coins,focused,trips FROM training_field ORDER BY save_id')) == [
    ('simulation-A',0,8,0,0),('simulation-B',0,8,0,0)]
db.execute("INSERT INTO save_game VALUES ('after-migration')")
db.execute("""INSERT INTO training_progress(save_id,created_at,updated_at)
              VALUES ('after-migration','2026-11-30','2026-11-30')""")
assert value("SELECT coins FROM training_field WHERE save_id='after-migration'") == 8
assert value("""SELECT count(*) FROM field_shop_stock s
                JOIN game_definition g ON g.id=s.definition_id JOIN asset a ON a.id=g.asset_id
                WHERE s.place_id='prep' AND g.kind='item'""") == 8
assert value("SELECT count(*) FROM field_quest_definition WHERE repeatable=1 AND id='courier'") == 1

# Exercise the snapshot rows and compare-and-swap used by a future SQL adapter.
db.execute("INSERT INTO training_field_quest VALUES (?,'tracing','active')",(sid,))
db.execute("INSERT INTO training_field_discovery VALUES (?,'tracing')",(sid,))
must_reject("INSERT INTO training_field_discovery VALUES (?,'tracing')",(sid,))
must_reject("INSERT INTO training_field_discovery VALUES (?,'missing')",(sid,))
must_reject("INSERT INTO training_field_quest VALUES (?,'missing','active')",(sid,))
must_reject("INSERT INTO training_field_quest VALUES (?,'courier','claimed')",(sid,))
must_reject("UPDATE training_field SET coins=-1 WHERE save_id=?",(sid,))
db.commit()
with db:
    assert db.execute("""UPDATE training_field SET revision=revision+1,coins=coins+6
                         WHERE save_id=? AND revision=0""",(sid,)).rowcount == 1
    assert db.execute("""UPDATE training_field_quest SET status='claimed'
                         WHERE save_id=? AND quest_id='tracing' AND status='active'""",(sid,)).rowcount == 1
    db.execute("INSERT INTO inventory VALUES (?,'item.field.ore',1)",(sid,))
assert db.execute("UPDATE training_field SET coins=coins+6 WHERE save_id=? AND revision=0",(sid,)).rowcount == 0
assert value('SELECT coins FROM training_field WHERE save_id=?',(sid,)) == 14
assert value("SELECT quantity FROM inventory WHERE save_id=? AND definition_id='item.field.ore'",(sid,)) == 1
assert value("SELECT coins FROM training_field WHERE save_id='simulation-B'") == 8

# A slot at the gate keeps its three known places; slots in the hall can see Bellgate.
preserved = {name:list(db.execute('SELECT * FROM '+name+' ORDER BY rowid'))
             for name in ('training_progress','training_visit','training_event','training_log',
                          'training_reward','training_view','training_field','inventory')}
db.executescript((MODEL/'05_city_routes.sql').read_text())
for table,rows in preserved.items():
    assert list(db.execute('SELECT * FROM '+table+' ORDER BY rowid')) == rows
assert value('SELECT count(*) FROM training_place') == 7
paths = {('hall','prep'),('gate','hall'),('bellgate','hall'),('bellgate','redforge'),
         ('redforge','sailport'),('floodgarden','sailport')}
assert set(db.execute('SELECT origin,destination FROM training_exit')) == paths | {(b,a) for a,b in paths}

def known(slot):
    return {row[0] for row in db.execute('SELECT place_id FROM training_discovery WHERE save_id=?',(slot,))}

starting = {'prep','hall','gate','bellgate'}
assert known(sid) == {'prep','hall','gate'}
assert known('simulation-B') == starting
db.execute("INSERT INTO save_game VALUES ('city-start')")
db.execute("""INSERT INTO training_progress(save_id,created_at,updated_at)
              VALUES ('city-start','2026-11-30','2026-11-30')""")
assert known('city-start') == starting
assert value("SELECT count(*) FROM training_visit WHERE save_id='city-start'") == 1
must_reject("UPDATE training_progress SET place_id='sailport' WHERE save_id='city-start'")
for place,found in [('hall',starting),('bellgate',starting|{'redforge'}),
                    ('redforge',starting|{'redforge','sailport'}),('sailport',starting|{'redforge','sailport','floodgarden'}),
                    ('floodgarden',starting|{'redforge','sailport','floodgarden'})]:
    db.execute('UPDATE training_progress SET place_id=?,turn=turn+1 WHERE save_id=?',(place,sid))
    assert known(sid) == found
db.execute("UPDATE training_progress SET place_id='sailport',turn=turn+1 WHERE save_id=?",(sid,))
assert [r[0] for r in db.execute('SELECT place_id FROM training_visit WHERE save_id=? ORDER BY ordinal',(sid,))] == [
    'hall','prep','gate','bellgate','redforge','sailport','floodgarden']
assert known('simulation-B') == starting

turn = value("SELECT turn FROM training_progress WHERE save_id=?",(sid,))
db.execute("INSERT INTO training_event VALUES (?,'city-turn',?,'sailport')",(sid,turn))
detail = json.dumps({'cityEvent':'shadow-bird','people':['잔교 아이']},ensure_ascii=False)
db.execute("INSERT INTO training_log VALUES (?,1,'city-log','city-turn','system','손그림자를 배웠다.','sailport',?)",(sid,detail))
must_reject("INSERT INTO training_log VALUES (?,2,'duplicate','city-turn','system','다시 적음','sailport',?)",(sid,detail))
assert value("SELECT json_extract(detail,'$.people[0]') FROM training_log WHERE save_id=? AND log_id='city-log'",(sid,)) == '잔교 아이'

# The PC worksheet belongs to its existing character. A legacy DB has no row to backfill.
legacy_slots = list(db.execute('SELECT * FROM save_character ORDER BY save_id'))
old_progress = list(db.execute('SELECT * FROM training_progress ORDER BY save_id'))
db.executescript((MODEL/'06_character_sheet.sql').read_text())
assert list(db.execute('SELECT * FROM save_character ORDER BY save_id')) == legacy_slots
assert list(db.execute('SELECT * FROM training_progress ORDER BY save_id')) == old_progress
assert value('SELECT count(*) FROM save_character_sheet') == 0

def export_player(slot):
    return json.loads(value('SELECT player FROM training_player_json WHERE save_id=?',(slot,)))

first = export_player(sid)
preset = export_player('simulation-B')
assert first == {'id':'character-simulation-A','name':'신규 등반자','ability':'비각성','bio':'알파',
                 'origin':'','presetId':None}
assert preset['name'] == '연우진' and preset['presetId'] == 'yeon-woojin'
assert 'sheet' not in preset and 'aliases' not in preset
sheet = {
    'job':'수문 기록원','level':'2','rank':'수련생','title':'탑의 기록자','appearance':'회색 곱슬머리','personality':'대답 전에 잠시 생각한다.',
    'speech':'또박또박 존댓말','background':'물버들뜰의 수위 장부를 맡았다.',
    'relationships':'사공과 죽마고우','abilityDetail':'흐르는 물소리를 구별한다.',
    'limits':'가까운 거리에서만','skills':'조각난 수위표 읽기','notes':'첫줄\n"둘째 줄", 원문 그대로',
    'stats':{'STR':0,'DEX':20,'INT':None,'VIT':7,'WIS':15,'LUK':None},
    'resources':{'hp':0,'maxHp':0,'mp':None,'maxMp':9999},
}
aliases = [{'throughTurn':2,'name':'이전 등반자'},{'throughTurn':6,'name':'항해사'}]
description = '업무를 마치고 탑으로 향했다.'
db.execute('INSERT INTO save_character_sheet VALUES (?,?,?,?)',
           (sid,description,json.dumps(sheet,ensure_ascii=False),json.dumps(aliases,ensure_ascii=False)))
assert export_player(sid) == {**first,'description':description,'sheet':sheet,'aliases':aliases}
assert export_player('simulation-B') == preset
for key,values in [('stats',{'WIS':-1}),('stats',{'INT':21}),('stats',{'DEX':1.5}),
                   ('stats',{'STR':True}),('resources',{'hp':'5'}),('resources',{'mp':10000}),
                   ('resources',{'hp':1,'maxHp':0}),('resources',{'mp':5,'maxMp':4})]:
    must_reject('UPDATE save_character_sheet SET sheet=? WHERE save_id=?',
                (json.dumps({**sheet,key:values}),sid))
must_reject('INSERT INTO save_character_sheet (save_id,sheet) VALUES (?,?)',
            ('simulation-B','{"stats":{"LUK":21}}'))
assert export_player(sid)['sheet'] == sheet
for resources in [{'hp':5,'maxHp':None,'mp':0,'maxMp':None},{'mp':None,'maxMp':3},{}]:
    db.execute('UPDATE save_character_sheet SET sheet=? WHERE save_id=?',
               (json.dumps({**sheet,'resources':resources}),sid))
    assert export_player(sid)['sheet']['resources'] == resources
assert list(db.execute('SELECT * FROM training_progress ORDER BY save_id')) == old_progress

# An unfinished training slot has its own first encounter, failed investigation and draft.
practice = 'simulation-B'
db.execute("INSERT INTO training_log VALUES (?,0,'original-arrival',NULL,'companion','좀 더 들어 보자.','hall',NULL)",(practice,))
db.execute("UPDATE training_progress SET place_id='gate',attempts=1,turn=2 WHERE save_id=?",(practice,))
db.execute("INSERT INTO training_event VALUES (?,'missed',2,'gate')",(practice,))
db.execute("""INSERT INTO training_log VALUES (?,1,'old-roll','missed','roll','눈 2','gate','{"success":false}')""",(practice,))
db.execute('INSERT INTO training_view VALUES (?,?)',(practice,json.dumps({'screen':'scene','draft':'작은 홈에 손을 댄다.'})))
# Another legacy slot has already walked to Bellgate before the new campaign existed.
waiting = 'city-start'
db.execute("UPDATE training_progress SET place_id='bellgate',turn=1 WHERE save_id=?",(waiting,))
db.execute("INSERT INTO training_event VALUES (?,'old-arrival',1,'bellgate')",(waiting,))
db.execute("INSERT INTO training_log VALUES (?,0,'first-visit','old-arrival','gm','옛 화덕에 들렀다.','bellgate',NULL)",(waiting,))
tables = ('save_game','save_character','save_character_sheet','inventory','learned_skill',
          'training_progress','training_discovery','training_visit','training_view','training_event','training_log',
          'training_reward','training_field','training_field_quest','training_field_discovery')
before_start_change = {table:list(db.execute('SELECT * FROM '+table+' ORDER BY rowid')) for table in tables}
db.executescript((MODEL/'07_bellgate_start.sql').read_text())
for table,rows in before_start_change.items():
    assert list(db.execute('SELECT * FROM '+table+' ORDER BY rowid')) == rows, table
assert value('PRAGMA foreign_keys') == 1
assert db.execute('PRAGMA foreign_key_check').fetchall() == []

# An omitted start opens the campaign, while an explicit hall opens practice.
campaign, training = 'outside-new', 'practice-new'
for slot in [campaign,training]:
    db.execute('INSERT INTO save_game VALUES (?)',(slot,))
db.execute("INSERT INTO training_progress(save_id,created_at,updated_at) VALUES (?,'now','now')",(campaign,))
db.execute("INSERT INTO training_progress(save_id,created_at,updated_at,place_id) VALUES (?,'now','now','hall')",(training,))

def places_visited(slot):
    return [row[0] for row in db.execute('SELECT place_id FROM training_visit WHERE save_id=? ORDER BY ordinal',(slot,))]

assert known(campaign) == {'bellgate','redforge','hall'} and places_visited(campaign) == ['bellgate']
assert known(training) == {'hall','prep','gate','bellgate'} and places_visited(training) == ['hall']
for slot,place in [(campaign,'bellgate'),(training,'hall')]:
    assert db.execute('SELECT place_id,turn,attempts,prepared FROM training_progress WHERE save_id=?',(slot,)).fetchone() == (place,0,0,0)
    assert value('SELECT coins FROM training_field WHERE save_id=?',(slot,)) == 8
    assert value('SELECT count(*) FROM training_event WHERE save_id=?',(slot,)) == 0
    assert value('SELECT count(*) FROM training_reward WHERE save_id=?',(slot,)) == 0

# The game writes the two opening lines at the starting place, without a turn.
for index,role in enumerate(['gm','companion']):
    db.execute('INSERT INTO training_log VALUES (?,?,?,NULL,?,?,?,?)',
               (campaign,index,'opening-'+role,role,'성문 밖에서 들린 말','bellgate',json.dumps({'topic':'campaign.opening'})))
assert value("""SELECT count(*) FROM training_log WHERE save_id=? AND place_id='bellgate'
             AND event_id IS NULL AND json_extract(detail,'$.topic')='campaign.opening'""",(campaign,)) == 2
assert value('SELECT turn FROM training_progress WHERE save_id=?',(campaign,)) == 0
must_reject("UPDATE training_progress SET place_id='sailport' WHERE save_id=?",(campaign,))
db.execute("UPDATE training_progress SET place_id='redforge',turn=1 WHERE save_id=?",(campaign,))
assert places_visited(campaign) == ['bellgate','redforge']
assert known(campaign) == {'bellgate','redforge','hall','sailport'}

# The player at Bellgate explicitly begins in place for a single turn.
old_visits = places_visited(waiting)
with db:
    db.execute('UPDATE training_progress SET turn=turn+1 WHERE save_id=?',(waiting,))
    db.execute("INSERT INTO training_event VALUES (?,'begin-story',2,'bellgate')",(waiting,))
    for pos,role in enumerate(['gm','companion'],start=1):
        db.execute("INSERT INTO training_log VALUES (?,?,?,'begin-story',?,?,'bellgate',?)",
                   (waiting,pos,'begin-'+role,role,'바깥에서 다시 만났다.',json.dumps({'topic':'campaign.opening'})))
assert places_visited(waiting) == old_visits == ['hall','bellgate']
assert value('SELECT turn FROM training_progress WHERE save_id=?',(waiting,)) == 2
assert value("SELECT body FROM training_log WHERE save_id=? AND log_id='first-visit'",(waiting,)) == '옛 화덕에 들렀다.'
assert value("SELECT count(*) FROM training_log WHERE save_id=? AND event_id='begin-story'",(waiting,)) == 2

# An old slot can leave for the campaign along the same map and revisit its unresolved threshold.
for place in ('hall','bellgate','redforge','bellgate','hall','gate'):
    db.execute('UPDATE training_progress SET place_id=?,turn=turn+1 WHERE save_id=?',(place,practice))
assert places_visited(practice) == ['hall','gate','bellgate','redforge']
assert value('SELECT attempts FROM training_progress WHERE save_id=?',(practice,)) == 1
assert value('SELECT count(*) FROM training_reward WHERE save_id=?',(practice,)) == 0
assert value('SELECT count(*) FROM training_log WHERE save_id=?',(practice,)) == 2
assert db.execute('PRAGMA integrity_check').fetchone() == ('ok',)

# Replace the fixed follower while preserving all old records, including unselected slots.
old_columns = ','.join(row[1] for row in db.execute('PRAGMA table_info(training_progress)'))
old_parties = list(db.execute(f'SELECT {old_columns} FROM training_progress ORDER BY save_id'))
old_rows = {table:list(db.execute('SELECT * FROM '+table+' ORDER BY rowid'))
            for table in tables if table != 'training_progress'}
db.executescript((MODEL/'08_player_party.sql').read_text())
assert list(db.execute(f'SELECT {old_columns} FROM training_progress ORDER BY save_id')) == old_parties
assert value('SELECT count(*) FROM training_progress WHERE encounter_id IS NOT NULL') == 0
for table,rows in old_rows.items():
    assert rows == list(db.execute('SELECT * FROM '+table+' ORDER BY rowid')), table
new_slot='select-party'
db.execute('INSERT INTO save_game VALUES (?)',(new_slot,))
db.execute("INSERT INTO training_progress(save_id,created_at,updated_at) VALUES (?,'now','now')",(new_slot,))
assert db.execute("SELECT place_id,companion_id,encounter_id FROM training_progress WHERE save_id=?",(new_slot,)).fetchone() == ('bellgate',None,None)
db.execute("INSERT INTO training_companion(id,label) VALUES ('baek-haedeun','백해든'),('custom-sori','소리')")
db.execute("UPDATE training_progress SET companion_id='baek-haedeun',encounter_id='custom-sori' WHERE save_id=?",(new_slot,))
for column in ('companion_id','encounter_id'):
    must_reject(f"UPDATE training_progress SET {column}='unknown-id' WHERE save_id=?",(new_slot,))
db.execute("UPDATE training_progress SET place_id='redforge',turn=1 WHERE save_id=?",(new_slot,))
assert db.execute('SELECT companion_id,encounter_id FROM training_progress WHERE save_id=?',(new_slot,)).fetchone() == ('baek-haedeun',None)
assert places_visited(new_slot) == ['bellgate','redforge']
db.execute('UPDATE training_progress SET companion_id=NULL WHERE save_id=?',(new_slot,))
assert value('SELECT companion_id FROM training_progress WHERE save_id=?',(new_slot,)) is None

# City's stock and commissions are additive. Existing funds, inventory, and accepted
# jobs remain the same, and each layer's goods refer to an actual icon in the pack.
economy_tables=('inventory','training_field','training_field_quest','training_field_discovery')
before_markets={table:list(db.execute('SELECT * FROM '+table+' ORDER BY rowid')) for table in economy_tables}
db.executescript((MODEL/'09_city_markets.sql').read_text())
for table,rows in before_markets.items():
    assert rows == list(db.execute('SELECT * FROM '+table+' ORDER BY rowid')), table
for city in ('bellgate','redforge','sailport','floodgarden'):
    assert value('SELECT count(*) FROM field_shop_stock s JOIN game_definition g ON s.definition_id=g.id '
                 'JOIN asset a ON g.asset_id=a.id WHERE s.place_id=?',(city,))==2
    assert value('SELECT count(*) FROM field_quest_definition WHERE place_id=? AND return_to=?',(city,city))==2
assert value("SELECT count(*) FROM field_shop_stock WHERE place_id='prep'")==8

db.execute('DELETE FROM save_game WHERE id=?',(sid,))
assert value('SELECT count(*) FROM training_view WHERE save_id=?',(sid,))==0
assert value('SELECT count(*) FROM inventory WHERE save_id=?',(sid,))==0
for table in ('training_field','training_field_quest','training_field_discovery','save_character_sheet'):
    assert value('SELECT count(*) FROM '+table+' WHERE save_id=?',(sid,)) == 0
assert db.execute('PRAGMA foreign_key_check').fetchall()==[]
# Relational reference for old primary contacts and additional simultaneous roles.
db.execute("UPDATE training_progress SET companion_id='baek-haedeun',encounter_id='custom-sori' WHERE save_id=?",(new_slot,))
db.executescript((MODEL/'10_scene_party.sql').read_text())
def party_roles():
    return list(db.execute("SELECT role,person_id FROM training_party_role WHERE save_id=? ORDER BY role,ordinal",(new_slot,)))
assert party_roles() == [('traveller','baek-haedeun'),('visitor','custom-sori')]
db.execute("INSERT INTO training_party_role VALUES (?,'custom-sori','traveller',1)",(new_slot,))
db.execute("INSERT INTO training_party_role VALUES (?,'custom-sori','helper',0)",(new_slot,))
db.execute("UPDATE training_progress SET place_id='sailport',turn=turn+1 WHERE save_id=?",(new_slot,))
assert party_roles() == [('traveller','baek-haedeun'),('traveller','custom-sori')]
assert db.execute('PRAGMA foreign_key_check').fetchall()==[]

# Apply 200-floor Tower DB atlas schema, seed rows, and save expedition progress tables.
db.executescript((MODEL/'11_tower_atlas.sql').read_text(encoding='utf-8'))
assert value('SELECT count(*) FROM tower_zone') == 21
assert value("SELECT count(*) FROM tower_zone WHERE tier='threshold'") == 1
assert value("SELECT count(*) FROM tower_zone WHERE tier='recorded'") == 10
assert value("SELECT count(*) FROM tower_zone WHERE tier='uncharted'") == 10
assert value('SELECT count(*) FROM tower_floor') == 201
assert value("SELECT count(*) FROM tower_floor WHERE encounter_type='구역 최종'") == 20
assert value('SELECT count(*) FROM tower_monster') == 60
assert value('SELECT count(*) FROM tower_loot') == 61
assert value("SELECT name FROM tower_zone WHERE id='Z00'") == '문턱도시'
assert value("SELECT final_boss FROM tower_zone WHERE id='Z10'") == '귀환을 기다리는 문지기 세온'
assert value("SELECT reward_name FROM tower_floor WHERE floor=98") == '수문장의 귀환패'
assert value("SELECT reward_name FROM tower_floor WHERE floor=100") == '귀환자의 인장'
assert value("SELECT reward_name FROM tower_floor WHERE floor=200") == '첫비의 물뿌리개'
assert value('SELECT gate100_opened FROM save_tower_progress WHERE save_id=?',(new_slot,)) == 0
must_reject('INSERT INTO save_tower_floor_state (save_id,floor,explored,cleared) VALUES (?,101,1,0)',(new_slot,))
must_reject('UPDATE save_tower_progress SET active_floor=101 WHERE save_id=?',(new_slot,))
db.execute('INSERT INTO save_tower_floor_state (save_id,floor,explored,cleared,cleared_turn) VALUES (?,98,1,1,2)',(new_slot,))
db.execute('INSERT INTO save_tower_floor_state (save_id,floor,explored,cleared,cleared_turn) VALUES (?,100,1,1,3)',(new_slot,))
db.execute('UPDATE save_tower_progress SET gate100_opened=1,active_floor=101,highest_floor=101 WHERE save_id=?',(new_slot,))
db.execute('INSERT INTO save_tower_floor_state (save_id,floor,explored,cleared) VALUES (?,101,1,0)',(new_slot,))
assert value('SELECT count(*) FROM save_tower_floor_state WHERE save_id=?',(new_slot,)) == 3

# Migrate a saved player, two registered cast members and a player-named companion.
old_player = export_player(practice)
db.executescript((MODEL/'12_character_gender.sql').read_text(encoding='utf-8'))
assert export_player(practice) == old_player
for gender in ('여성','남성'):
    db.execute('UPDATE save_character SET gender=? WHERE save_id=?',(gender,practice))
    assert export_player(practice) == {**old_player,'gender':gender}
must_reject("UPDATE save_character SET gender='임의' WHERE save_id=?",(practice,))
assert dict(db.execute('SELECT label,gender FROM training_companion')) == {
    '남라온':'여성','백해든':'남성','소리':None,
}
must_reject("UPDATE training_companion SET gender='임의' WHERE id='nam-raon'")
assert db.execute('PRAGMA foreign_key_check').fetchall()==[]

# Outer-world regions are setting records only: they must not change saves or the playable graph.
graph = list(db.execute('SELECT * FROM training_path ORDER BY a,b'))
visits = list(db.execute('SELECT * FROM training_visit ORDER BY save_id,ordinal'))
db.executescript((MODEL/'13_world_regions.sql').read_text(encoding='utf-8'))
assert list(db.execute('SELECT * FROM training_path ORDER BY a,b')) == graph
assert list(db.execute('SELECT * FROM training_visit ORDER BY save_id,ordinal')) == visits
assert value('SELECT count(*) FROM world_region') == 6
assert value('SELECT count(*) FROM world_town') == 7
assert value("SELECT count(*) FROM world_town WHERE region_id='heartland'") == 2
assert value('SELECT count(*) FROM invalid_world_town') == 0
assert value('SELECT count(*) FROM invalid_world_endpoint') == 0
assert value('SELECT min(n) FROM (SELECT count(*) AS n FROM world_district GROUP BY town_id)') >= 2
assert value('SELECT max(n) FROM (SELECT count(*) AS n FROM world_district GROUP BY town_id)') <= 5
assert value("SELECT count(*) FROM world_town AS t WHERE NOT EXISTS (SELECT 1 FROM world_lore WHERE town_id=t.id AND kind='custom')") == 0
assert value("SELECT count(*) FROM world_town AS t WHERE NOT EXISTS (SELECT 1 FROM world_lore WHERE town_id=t.id AND kind='dilemma')") == 0
assert value("SELECT count(*) FROM world_town WHERE id IN (SELECT id FROM training_place)") == 0
assert {row[0] for row in db.execute("SELECT destination FROM world_exit WHERE origin IN ('bellgate','sailport')")} == {'orchardfold','cloudanchor'}
must_reject("INSERT INTO world_district VALUES ('orchardfold.extra4','orchardfold',6,'x','X','x','x','x','x','x')")
must_reject("INSERT INTO world_district VALUES ('sunveil.wrong','orchardfold',4,'x','X','x','x','x','x','x')")
for bad in (("bellgate','nowhere"), ("bellgate','redforge")):
    try:
        db.execute("INSERT INTO world_route VALUES ('"+bad+"','x',1,'x','x')")
    except sqlite3.IntegrityError:
        continue
    raise AssertionError('world_route accepted '+bad)
assert db.execute('PRAGMA foreign_key_check').fetchall()==[]

# 사과울 opens as the first playable outer-world town. Existing turns and visits stay intact.
at_bellgate = 'orchard-check'
db.execute("INSERT INTO save_game VALUES (?)",(at_bellgate,))
db.execute("INSERT INTO training_progress (save_id,created_at,updated_at) VALUES (?,?,?)",(at_bellgate,'2026-12-04T00:00:00Z','2026-12-04T00:00:00Z'))
visits = list(db.execute('SELECT * FROM training_visit ORDER BY save_id,ordinal'))
turns = list(db.execute('SELECT save_id,turn,place_id FROM training_progress ORDER BY save_id'))
db.executescript((MODEL/'14_orchardfold.sql').read_text(encoding='utf-8'))
assert list(db.execute('SELECT * FROM training_visit ORDER BY save_id,ordinal')) == visits
assert list(db.execute('SELECT save_id,turn,place_id FROM training_progress ORDER BY save_id')) == turns
assert value("SELECT label FROM training_place WHERE id='orchardfold'") == '사과울'
assert value("SELECT count(*) FROM training_exit WHERE origin='orchardfold'") == 1
assert value("SELECT count(*) FROM training_discovery WHERE save_id=? AND place_id='orchardfold'",(at_bellgate,)) == 1
assert value("SELECT count(*) FROM training_discovery WHERE place_id='orchardfold' AND save_id IN (SELECT save_id FROM training_progress WHERE place_id<>'bellgate')") == 0
assert value("SELECT count(*) FROM field_shop_stock WHERE place_id='orchardfold'") == 2
assert value("SELECT count(*) FROM field_quest_definition WHERE place_id='orchardfold'") == 2
db.execute("UPDATE training_progress SET place_id='orchardfold',turn=turn+1 WHERE save_id=?",(at_bellgate,))
assert value("SELECT max(ordinal) FROM training_visit WHERE save_id=?",(at_bellgate,)) == 1
assert value("SELECT count(*) FROM training_discovery WHERE save_id=? AND place_id='bellgate'",(at_bellgate,)) == 1
must_reject("UPDATE training_progress SET place_id='redforge' WHERE save_id=?",(at_bellgate,))
assert db.execute('PRAGMA foreign_key_check').fetchall()==[]

# Later outer-world towns open the same way, one migration each, next to a town already open.
OUTER_TOWNS = [
    ('15_fourways.sql', 'fourways', ['orchardfold']),
    ('16_sunveil.sql', 'sunveil', ['fourways']),
    ('17_charwood.sql', 'charwood', ['fourways']),
    ('18_sumbi.sql', 'sumbi', ['fourways']),
    ('19_cloudanchor.sql', 'cloudanchor', ['sailport', 'sunveil']),
    ('20_scalemere.sql', 'scalemere', ['charwood', 'sumbi']),
    ('21_glimmercove.sql', 'glimmercove', ['sumbi', 'sunveil']),
    ('22_snowcrest.sql', 'snowcrest', ['charwood']),
    ('23_glowmarsh.sql', 'glowmarsh', ['scalemere']),
    ('24_feverbloom.sql', 'feverbloom', ['fourways', 'glowmarsh', 'snowcrest']),
]
for script, town, neighbours in OUTER_TOWNS:
    visits = list(db.execute('SELECT * FROM training_visit ORDER BY save_id,ordinal'))
    db.executescript((MODEL/script).read_text(encoding='utf-8'))
    assert list(db.execute('SELECT * FROM training_visit ORDER BY save_id,ordinal')) == visits
    assert value("SELECT label FROM training_place WHERE id=?",(town,)) == value("SELECT name FROM world_town WHERE id=?",(town,))
    assert sorted(r[0] for r in db.execute("SELECT destination FROM training_exit WHERE origin=?",(town,))) == sorted(neighbours)
    assert value("SELECT count(*) FROM field_shop_stock WHERE place_id=?",(town,)) == 2
    assert value("SELECT count(*) FROM field_quest_definition WHERE place_id=?",(town,)) == 2
    assert value("SELECT count(*) FROM training_discovery WHERE place_id=? AND save_id NOT IN (SELECT save_id FROM training_progress WHERE place_id IN (%s))" % ','.join('?'*len(neighbours)),(town,*neighbours)) == 0
    db.execute("UPDATE training_progress SET place_id=?,turn=turn+1 WHERE save_id=? AND place_id=?",(town,at_bellgate,neighbours[0]))
    db.execute("UPDATE training_progress SET place_id=?,turn=turn+1 WHERE save_id=? AND place_id=?",(neighbours[0],at_bellgate,town))
# 약속굴은 숨은 장소다. 설명 행(world_*)과 기존 기록의 발견 행 없이 장소·길·상점·의뢰만 연다.
visits = list(db.execute('SELECT * FROM training_visit ORDER BY save_id,ordinal'))
discoveries = value("SELECT count(*) FROM training_discovery")
db.executescript((MODEL/'25_promisehold.sql').read_text(encoding='utf-8'))
assert list(db.execute('SELECT * FROM training_visit ORDER BY save_id,ordinal')) == visits
assert value("SELECT label FROM training_place WHERE id='promisehold'") == '약속굴'
assert value("SELECT count(*) FROM world_town WHERE id='promisehold'") == 0
assert sorted(r[0] for r in db.execute("SELECT destination FROM training_exit WHERE origin='promisehold'")) == ['charwood','snowcrest']
assert value("SELECT count(*) FROM field_shop_stock WHERE place_id='promisehold'") == 2
assert value("SELECT count(*) FROM field_quest_definition WHERE place_id='promisehold'") == 2
assert value("SELECT count(*) FROM training_discovery") == discoveries
# 바람말은 사과울·해가림 두 곳과 길을 잇고, 지금 이어진 쪽은 게임이 날짜로 고른다.
for script, town, neighbours in [('26_windmane.sql', 'windmane', ['orchardfold', 'sunveil'])]:
    visits = list(db.execute('SELECT * FROM training_visit ORDER BY save_id,ordinal'))
    db.executescript((MODEL/script).read_text(encoding='utf-8'))
    assert list(db.execute('SELECT * FROM training_visit ORDER BY save_id,ordinal')) == visits
    assert value("SELECT label FROM training_place WHERE id=?",(town,)) == value("SELECT name FROM world_town WHERE id=?",(town,))
    assert sorted(r[0] for r in db.execute("SELECT destination FROM training_exit WHERE origin=?",(town,))) == sorted(neighbours)
    assert value("SELECT count(*) FROM world_district WHERE town_id=?",(town,)) == 4
    assert value("SELECT count(*) FROM field_shop_stock WHERE place_id=?",(town,)) == 2
    assert value("SELECT count(*) FROM field_quest_definition WHERE place_id=?",(town,)) == 2
assert db.execute('PRAGMA foreign_key_check').fetchall()==[]
assert value('PRAGMA integrity_check')=='ok'
print('Passed: legacy data, characters, map, turns, rewards, field stock and quests, city routes and receipts, slot profile JSON round-trip, stats, optional resources, campaign and training starts, independent encounters and companions, revisits, revision guards, cascade, 200-floor tower DB, outer-world regions, and the 사과울 route.')
