import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame} from '../dist/game/engine.js';
import {plausiblePersonName,scanScenePresence} from '../dist/game/party-events.js';

const present = (state,gm) => scanScenePresence(state,gm).present;

test('a name inside a relative clause about an object or memory does not put that person in the scene',()=>{
  const s=createGame({name:'단비'});
  for (const gm of [
    '단비는 사현서가 챙겨준 코트를 입었다.',
    '사현서가 챙겨준 코트를 여몄다. 바람이 차가웠다.',
    '사현서와 나눴던 대화가 떠올랐다.',
    '모세가 남긴 쪽지를 펼쳤다.',
    '사현서가 건네준 차를 한 모금 마셨다.',
    '사현서가 말했던 골목이 눈앞에 나타났다.',
  ]) assert.deepEqual(present(s,gm),[],gm);
});

test('a person who actually acts in the sentence is still found',()=>{
  const s=createGame({name:'단비'});
  for (const gm of [
    '사현서가 낡은 코트를 여미며 다가왔다.',
    '사현서가 조용한 목소리로 말했다.',
    '사현서가 작은 상자를 내밀었다.',
    '사현서가 문 앞에 서 있었다.',
    '사현서가 준비한 듯 웃었다.',
    '사현서가 다가와 챙겨준 코트를 내밀었다.',
    '사현서가 긴 머리를 쓸어 넘기며 웃었다.',
  ]) assert.deepEqual(present(s,gm),['사현서'],gm);
});

test('count words after a role are not names',()=>{
  const s=createGame({name:'단비'});
  for (const gm of [
    '행상 하나가 지나갔다.',
    '짐꾼 둘이 수레를 밀고 지나갔다.',
    '주민 몇이 고개를 돌렸다.',
    '상인 여럿이 좌판을 걷었다.',
  ]) assert.deepEqual(present(s,gm),[],gm);
  assert.deepEqual(present(s,'상인 보람이 좌판을 정리했다.'),['보람']);
});

test('a count word stored by an older turn is not detected again',()=>{
  const s=createGame({name:'단비'});
  s.scenePeople=['둘'];
  assert.deepEqual(present(s,'둘이 나란히 골목을 걸었다.'),[]);
});

test('guesses and future plans do not place a person here',()=>{
  const s=createGame({name:'단비'});
  for (const gm of [
    '사현서가 올지도 모른다.',
    '사현서가 곧 돌아올 것이다.',
    '사현서는 지금쯤 공방에서 일하고 있을 것이다.',
  ]) assert.deepEqual(present(s,gm),[],gm);
  assert.deepEqual(scanScenePresence(s,'사현서가 곧 떠날 것이다.').departed,[]);
});

test('given names that are ordinary words need the full name or an earlier meeting',()=>{
  const s=createGame({name:'단비'});
  for (const gm of ['혜성이 밤하늘을 가로질렀다.','비가 그친 지 이레가 지났다.','연호가 울려 퍼졌다.','현서가 고개를 끄덕였다.'])
    assert.deepEqual(present(s,gm),[],gm);
  assert.deepEqual(present(s,'연혜성이 손을 흔들었다.'),['연혜성']);
  assert.deepEqual(present(s,'사현서가 다가왔다. 현서가 웃었다.'),['사현서']);
  s.scenePeople=['사현서'];
  assert.deepEqual(present(s,'현서가 고개를 끄덕였다.'),['사현서']);
});

test('"그녀" does not hand a departure to a man in the cast',()=>{
  const s=createGame({name:'단비'});
  assert.deepEqual(scanScenePresence(s,'사현서가 웃었다. 그녀는 골목으로 사라졌다.').departed,[]);
  assert.deepEqual(scanScenePresence(s,'편도아가 웃었다. 그녀는 골목으로 사라졌다.').departed,['편도아']);
});

test('generic voices are not people',()=>{
  for (const name of ['상인','목소리','둘','모두','사람들','누군가']) assert.equal(plausiblePersonName(name),false,name);
  for (const name of ['사현서','보람','수린']) assert.equal(plausiblePersonName(name),true,name);
});
