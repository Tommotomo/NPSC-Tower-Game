import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {basename,resolve} from 'node:path';
import {parseArgs} from 'node:util';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {estimateInputTokens} from '../dist/game/model-request-history.js';

const projectRoot=fileURLToPath(new URL('../',import.meta.url));
const {positionals:paths,values}=parseArgs({allowPositionals:true,options:{json:{type:'boolean'},tokenizer:{type:'string'}}});
if (paths.length>2) throw Error('node scripts/compare-prompts.mjs [기준_프로젝트] [비교_프로젝트] [--tokenizer o200k_base.js] [--json]');
let encode;
if (values.tokenizer) {
  if (basename(values.tokenizer)!=='o200k_base.js') throw Error('o200k_base.js 인코딩 모듈 경로를 지정하세요.');
  ({encode}=await import(pathToFileURL(resolve(values.tokenizer)).href));
  if (typeof encode!=='function') throw Error('토크나이저가 encode()를 제공해야 합니다.');
}
const beforeRoot=paths[0] && resolve(paths[0]);
const afterRoot=paths[1] ? resolve(paths[1]) : projectRoot;
// Results measured on the working tree immediately before the prompt change.
// A different state must be measured against a supplied reference build.
const recorded=[
  ['혼자 시작','1233a4e435b7fcbf5ac4f002a0ee10505239cfc3bbff3242000d8b73e5300e91',3284,443,972],
  ['종문성 첫 행동','7d17b24b9a133ea630749e9d3d6a6c4f7517ab311aa03c0996f9412a55750918',21812,5715,7110],
  ['1층 근접 공격','738ff77c025c0d8ad7ae4f5d10ca83dc8c5236723c818af610235446980606e7',23087,7007,7892],
  ['5인 파티 대화','1154d94f135fade0ba9c9c690563fc521d0c51d9625a6437701bfe33023d1b91',22298,18892,10940],
  ['12턴 저장 후 대화','72b3cbc8360c2f39c9512e8397e3db07ace3f5f3aecb3f21eb20f0eb493a11cc',22476,15509,10090],
  ['등반자 시트 조회','d39f492f44911728922814df2358d5f7a8cabd65da3d693b6f85c4c85c96274e',22062,3966,6647],
  ['발견 도감 조회','fba2a63fd6d38fd6c5e62a956d42f8d51b3e34bc89ba32f9394ae354b58ad614',50,61,34],
  ['준비실 상점 문의','e6f74f53451fee7f45341b600dbab56ea95eb3bf11aa25fe884efb9f5214818b',22380,10241,8476],
];

async function game(root) {
  const load=file=>import(pathToFileURL(resolve(root,'dist/game',file+'.js')).href);
  const [engine,turn,city,party,opening]=await Promise.all([
    load('engine'),load('reply-turn'),load('city-exploration'),load('party'),load('profile-opening'),
  ]);
  return {...engine,...turn,...city,...party,...opening};
}

// Keep the map seed, encounter casting and saved timestamps reproducible. Build
// the slots once, then give each version an independent copy of the same bytes.
let sequence=0;
Object.defineProperty(globalThis.crypto,'randomUUID',{value:()=>'00000000-0000-4000-8000-'+String(++sequence).padStart(12,'0')});
const fixedTime='2026-12-01T00:00:00.000Z';
Date.now=()=>Date.parse(fixedTime);
function fixtures(api) {
  const rows=[];
  const save=(label,state,opening=false)=>{
    state.createdAt=state.updatedAt=fixedTime;
    // Both builds load the same pre-clock save format used for the baseline.
    const snapshot=structuredClone(state);
    delete snapshot.clock;
    if (snapshot.pendingReply?.scene) delete snapshot.pendingReply.scene.clock;
    rows.push({label,bytes:JSON.stringify(snapshot),opening});
  };
  const act=(state,text,wait=true)=>api.advanceScene(state,{kind:'act',text,expectedTurn:state.turn},wait);
  const pc={name:'여울'};
  const solo=api.createGame(pc);
  save('혼자 시작',solo,true);
  act(solo,'종문성 광장을 둘러본다.');
  save('종문성 첫 행동',solo);

  const climb=api.createGame(pc);
  api.moveTo(climb,'tower0');
  api.stageCityEncounter(climb,'tower0-register');
  api.moveTo(climb,'tower1');
  api.stageCityEncounter(climb,'tower1-trace');
  api.advanceScene(climb,{kind:'discover',discovery:'tower1-attack-melee',expectedTurn:climb.turn},true);
  save('1층 근접 공격',climb);

  const group=api.createGame(pc,{firstMeeting:'남라온',travelTogether:true});
  for (const name of ['원새벽','미리암','모세']) api.changeParty(group,'join',name);
  act(group,'모세와 우물가에서 이야기를 나눈다.');
  save('5인 파티 대화',group);

  const long=api.createGame(pc,{firstMeeting:'미리암',travelTogether:true});
  const declarations=[
    '시장 골목을 천천히 걷는다.','좌판의 빵 냄새를 맡는다.','미리암에게 아침 시장은 어떤지 묻는다.',
    '우물 근처에서 잠시 걸음을 멈춘다.','종이 몇 번 울리는지 세어 본다.','누가 종을 울리는지 미리암에게 묻는다.',
    '그늘에서 시장을 바라본다.','맞은편 지붕에 새가 내려앉는지 살핀다.','미리암과 우물가를 한 바퀴 돈다.',
    '주변에서 들리는 소리에 귀를 기울인다.','다음에 걷고 싶은 길을 물어본다.','지나온 골목의 이름을 일지에 적는다.',
  ];
  for (const words of declarations) act(long,words,false);
  const reopened=api.restoreRecord(JSON.parse(JSON.stringify(long)));
  act(reopened,'미리암, 아까 우물가에서 들은 종소리를 기억해?');
  save('12턴 저장 후 대화',reopened);

  const sheet=api.createGame({name:'여울',sheet:{stats:{STR:10},resources:{hp:9,maxHp:12}}});
  act(sheet,'내 현재 HP는?');
  save('등반자 시트 조회',sheet);
  const atlas=api.createGame(pc);
  act(atlas,'1층 보상은 뭐야?');
  save('발견 도감 조회',atlas);

  const shop=api.createTrainingGame(pc);
  api.moveTo(shop,'prep');
  act(shop,'준비실 보급 상인에게 물약 가격을 묻는다.');
  save('준비실 상점 문의',shop);
  return rows;
}

async function measure(api,fixture) {
  const state=api.restoreRecord(JSON.parse(fixture.bytes));
  let request;
  if (fixture.opening) {
    const captured=Error('Captured opening; mock stops before saving.');
    await assert.rejects(api.generateProfileOpening(state,{async generate(input) {
      request=input;
      throw captured;
    }}),error=>error===captured);
  } else {
    const id=state.pendingReply.id;
    if (api.needsSceneModel && !api.needsSceneModel(state,id)) return {calls:0,systemBytes:0,promptBytes:0,tokens:0,...(encode ? {o200k:0} : {})};
    request=api.buildSceneRequest(state,id);
  }
  assert.equal(typeof request?.system,'string');
  assert.equal(typeof request.prompt,'string');
  return {calls:1,systemBytes:Buffer.byteLength(request.system),promptBytes:Buffer.byteLength(request.prompt),
    tokens:estimateInputTokens(request.system,request.prompt),
    ...(encode ? {o200k:encode(request.system).length+encode(request.prompt).length} : {})};
}

const after=await game(afterRoot);
const before=beforeRoot ? await game(beforeRoot) : null;
const samples=fixtures(before || after);
const results=[];
for (const fixture of samples) {
  const stateHash=createHash('sha256').update(fixture.bytes).digest('hex');
  const startingSequence=sequence;
  let previous;
  if (before) previous=await measure(before,fixture);
  else {
    const original=recorded.find(([scene])=>scene===fixture.label);
    if (!original || original[1]!==stateHash) {
      throw Error(fixture.label+'의 저장 상태가 기록된 기준선과 다릅니다. 비교할 이전 프로젝트 경로를 지정하세요.');
    }
    const [, ,systemBytes,promptBytes,o200k]=original;
    previous={calls:1,systemBytes,promptBytes,tokens:Math.ceil((systemBytes+promptBytes)/3),...(encode ? {o200k} : {})};
  }
  sequence=startingSequence;
  const current=await measure(after,fixture);
  results.push({scene:fixture.label,stateHash,before:previous,after:current});
}
if (values.json) {
  console.log(JSON.stringify(results,null,2));
} else {
  console.table(results.map(({scene,before,after})=>({
    '장면':scene,'이전 시스템 B':before.systemBytes,'이전 장면 B':before.promptBytes,'이전 추정':before.tokens,
    '시스템 B':after.systemBytes,'장면 B':after.promptBytes,'입력 추정':after.tokens,'호출':after.calls,
    ...(encode ? {'이전 o200k':before.o200k,'현재 o200k':after.o200k} : {}),
  })));
}
