import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {createGame, PLACES, restoreRecord} from '../dist/game/engine.js';
import {changeParty} from '../dist/game/party.js';
import {renderPresenceIntelPanel} from '../dist/ui/tactical-intel.js';
import {companionView} from '../dist/ui/views.js';

function checkPortraits(state, name, expectedText, expectedLabel, {inPresence = true} = {}) {
  const cards = renderPresenceIntelPanel(state).match(/<article class="presence-card"[\s\S]*?<\/article>/g) || [];
  const card = cards.find(html=>html.includes('class="presence-name">'+name+'</strong>'));
  const profile = companionView({state,places:PLACES});
  if (inPresence) assert.ok(card, name+' must have a presence card');
  else assert.equal(card, undefined, name+' must stay hidden from presence panel');
  assert.ok(profile.includes('class="vx-person-name">'+name+'</h3>'));
  const targets = inPresence ? [[card,'presence-avatar'],[profile,'vx-person-avatar']] : [[profile,'vx-person-avatar']];
  for (const [html,container] of targets) {
    const portrait = html.split('class="'+container+'">')[1].split('</div>')[0];
    if (expectedText === null) {
      assert.doesNotMatch(portrait,/sb-lv-badge/);
    } else {
      assert.ok(portrait.includes('aria-label="'+expectedLabel+'"'));
      assert.ok(portrait.includes('>'+expectedText+'</span>'));
    }
    if (expectedText === '???') assert.doesNotMatch(html,/lv\.\s*42|레벨\s*42/i);
  }
}

test('encountered and cooperating NPC portraits conceal levels until joining the party',()=>{
  let state = createGame({name:'단비'},{firstMeeting:'남라온'});
  checkPortraits(state,'남라온','???','레벨 미확인');
  changeParty(state,'cooperate','남라온');
  checkPortraits(state,'남라온','???','레벨 미확인');
  changeParty(state,'join','남라온');
  checkPortraits(state,'남라온','LV.42','레벨 42');
  state = restoreRecord(structuredClone(state));
  checkPortraits(state,'남라온','LV.42','레벨 42');
  changeParty(state,'leave','남라온');
  changeParty(state,'meet','남라온');
  checkPortraits(state,'남라온','???','레벨 미확인');
});

test('a traveller without a configured level gets a visible level even with a fallback portrait',()=>{
  const state = createGame({name:'단비'},{firstMeeting:'새 길잡이'});
  checkPortraits(state,'새 길잡이',null,null,{inPresence:false});
  changeParty(state,'join','새 길잡이');
  checkPortraits(state,'새 길잡이','LV.01','레벨 1');
});

test('presence avatar level badges stay bold for both hidden (???) and numeric levels',()=>{
  const css = readFileSync(new URL('../dist/ui/tactical-dossier.css', import.meta.url), 'utf8');
  assert.doesNotMatch(css, /\.presence-avatar\s+\.sb-lv-badge\s*\{[^}]*font-weight\s*:\s*[1-5]00/);
  assert.match(css, /\.presence-avatar\s+\.sb-lv-badge\s*\{[^}]*font-weight\s*:\s*(?:700|800|900|bold)\b/);
});
