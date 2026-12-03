import {fieldView} from './field-kit.js';
import {itemRecovery,companionHealAmount} from './item-recovery.js';
import {combatRecoveryAction} from './expedition-combat.js';
import {usesLegacyCombatRules} from './combat-rules.js';

export function combatRecoveryItems(state) {
  // A waiting reply only locks the bag. Reuse the render's field view when nothing waits.
  const unlocked=state.pendingReply==null ? state : {...state,pendingReply:undefined};
  return fieldView(unlocked).bag.flatMap(item=>{
    if (!item.consumable || item.action!=='use' || !(item.quantity>0)) return [];
    const effect=itemRecovery(item,true);
    const amount=effect?.amount ?? companionHealAmount(item,true);
    if (!(amount>0)) return [];
    return [{id:item.id,name:item.name,resource:effect?.resource ?? 'hp',amount,dynamic:item.dynamic===true,quantity:item.quantity}];
  });
}

export function combatSupplyActions(state) {
  if (usesLegacyCombatRules(state)) return [];
  return combatRecoveryItems(state).map(item=>combatRecoveryAction(state,item)).filter(Boolean);
}

export function validCombatSupplyReceipt(state,scene) {
  const row=scene.log.find(line=>line.combatTactic?.kind==='item');
  if (!row) return true;
  const supplied=row.combatTactic.item;
  const actual=combatRecoveryItems(state).find(item=>item.id===supplied?.id);
  return Boolean(actual && ['id','name','resource','amount'].every(key=>actual[key]===supplied[key]) &&
    actual.dynamic===(supplied.dynamic===true));
}
