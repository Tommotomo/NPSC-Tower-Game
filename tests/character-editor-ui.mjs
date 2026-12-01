import test from 'node:test';
import assert from 'node:assert/strict';
import {gameSettingsView} from '../dist/ui/game-settings.js';
import {playerAnswers} from '../dist/ui/player-editor.js';
import {createView} from '../dist/ui/views.js';

const form={name:'유담',origin:'<사라진 지도>의 항로를 복원한다.',
  sheet:{job:'지도 수선공',skills:'지워진 획을 읽는다.',limits:'비를 맞으면 잉크가 번진다.',stats:{WIS:12},resources:{hp:0,maxHp:5}}};

test('a new climber starts with an empty name and can customize each part independently',()=>{
  const blank=createView({form:{}});
  assert.match(blank,/<input\b(?=[^>]*name="name")(?=[^>]*\brequired\b)(?=[^>]*value="")[^>]*>/);
  assert.doesNotMatch(blank,/data-act="origin"|name="guideAnswer"|data-act="guide-|백영원|연우진|백은재/);
  for (const key of ['job','origin','skills','limits','WIS','hp','partyChoice','travelTogether']) {
    assert.match(blank,new RegExp('name="'+key+'"'));
  }
  for (const key of ['job','origin','skills','limits']) {
    const buttons=blank.match(/<button\b[^>]*>/g).filter(tag=>tag.includes('data-act="use-idea"') && tag.includes('data-field="'+key+'"'));
    assert.ok(buttons.length>=2,key+' can be selected separately from other profile fields');
  }
  assert.match(blank,/data-opening-preview/);
  assert.match(blank,/종문성에서 시작/);
  const creation=createView({form});
  assert.match(creation,/지도 수선공/);
  assert.match(creation,/&lt;사라진 지도&gt;/);
  assert.doesNotMatch(creation,/<사라진 지도>/);
  assert.match(creation,/name="WIS"[^>]*value="12"/);
  assert.match(creation,/name="hp"[^>]*value="0"/);
});

test('an existing profile still has direct fields and avatar controls without selecting another opening',()=>{
  const editing=gameSettingsView({state:{player:form},editDraft:form});
  assert.match(editing,/name="name"[^>]*value="유담"/);
  assert.match(editing,/name="job"[^>]*value="지도 수선공"/);
  assert.match(editing,/name="WIS"[^>]*value="12"/);
  assert.match(editing,/name="hp"[^>]*value="0"/);
  assert.match(editing,/name="avatarUrl"/);
  assert.match(editing,/data-avatar-file/);
  assert.match(editing,/type="submit"/);
  assert.doesNotMatch(editing,/name="partyChoice"|name="guideAnswer"/);
});

test('gender offers the same two choices at registration and in the saved profile editor',()=>{
  for (const gender of [undefined,'여성','남성']) {
    const player = {...form,gender};
    const create = createView({form:player});
    const edit = gameSettingsView({state:{player},editDraft:player});
    for (const markup of [create,edit]) {
      const radios = [...markup.matchAll(/<input type="radio" name="gender" value="([^"]+)"( checked)?>/g)];
      assert.deepEqual(radios.map(match=>match[1]),['남성','여성']);
      assert.deepEqual(radios.filter(match=>match[2]).map(match=>match[1]),gender ? [gender] : []);
    }
    const basic = playerAnswers(player,1).split('</details>')[0];
    assert.match(basic,/<details\b[^>]* open>/);
    assert.ok(basic.includes('<dt>성별</dt><dd>'+(gender || '미설정')+'</dd>'));
  }
});
