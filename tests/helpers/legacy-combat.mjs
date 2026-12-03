// Regression fixtures deliberately exercise a battle started under the v3 rules.
// New tactical behavior has separate coverage in tactical-combat.mjs.
export function useLegacyCombatFixture(state,floors=[1]) {
  state.tower.combatRules={version:1,encounters:Object.fromEntries(floors.map(floor=>[floor,
    {version:3,round:0,skillReady:{},commandReady:{},healed:[],participants:[],engaged:false}]))};
  state.career.combatLoadout??=[];
  return state;
}
