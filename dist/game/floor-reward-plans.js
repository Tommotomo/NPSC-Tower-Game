// Keys are the stable origins of one-off floor rewards. Tools keep their
// original inventory IDs. Only a recipe creates a separate finished article.
export const floorRecipes = new Map([
  [1, {name:'초급 호각',kind:'signal'}],
  [4, {name:'끈끈이 덫',kind:'trap'}],
  [12,{name:'탐침봉',kind:'survey'}],
  [16,{name:'진주단추 잠수복',kind:'shelter',slot:'armor'}],
  [43,{name:'사각 못 보강 방패',kind:'shelter',slot:'armor'}],
  [118,{name:'등납 덧댄 경갑',kind:'shelter',slot:'armor'}],
  [129,{name:'첫 날갯짓 활강복',kind:'survey',slot:'armor'}],
  [162,{name:'비스킷 경량 방패',kind:'shelter',slot:'armor'}],
  [169,{name:'코코아색 장식 갑주',kind:'shelter',slot:'armor'}],
]);

// Each ordinary reward has a field use, an explicit recipe, or a named NPC
// or gate. Ten-floor boss relics have their own authored rules.
const uses = {
  signal:[9,26,31,35,41,45,56,59,68,73,117,148,174,193],
  fish:[3,11,14,39,75],
  gather:[7,22,25,28,36,62,155,157,158,159,172,191,194,196],
  trap:[8,17,33,52,115],
  mark:[32,77,131,132,133,134,135,137,139,175,177,178,192],
  repair:[13,15,18,24,38,111,116,121,128,146],
  shelter:[2,5,6,21,37,44,48,51,53,69,71,74,78,81,82,83,86,102,103,112,114,122,142,145,147,149,151,154,163,173,198],
  lore:[49,76,85,92,94,95,97,125,127,138,181,182,183,184,185,186,188,189],
  worksite:[19,65,67,91,96,108,144,153,171,187,195,197],
  meal:[47,57,113,165],
  finish:[55,88,93,124,161],
  survey:[23,27,29,34,42,46,54,58,61,63,64,66,72,79,84,87,89,101,104,105,106,107,109,119,123,126,136,141,143,152,156,164,167,168,176,179,199],
};

export const floorUseKinds=new Map(Object.entries(uses).flatMap(([kind,floors])=>floors.map(floor=>[floor,kind])));
export const componentFloors=new Set([...floorRecipes].filter(([,recipe])=>recipe.slot).map(([floor])=>floor));

export const campMeal={id:'item.floor-camp-meal',name:'원정 야영식',category:'식료품',subcategory:'빵·조리식',
  description:'현지 식재료로 직접 준비한 한 끼. HP 4 회복.',effect:{resource:'hp',amount:4}};
export const riverFish={id:'item.floor-river-fish',name:'여울 물고기',category:'재료',subcategory:'식재료·곡물',tags:['food'],
  description:'여울이나 잔잔한 수로에서 낚은 식재료. 보리 영감에게 맡기거나 야영 식기로 조리할 수 있다.'};

// Use a recovered part at the installation it fits. The map retains a
// per-item receipt even when the underlying floor encounter was already won.
export const worksiteTargets={
  19:[19],65:[65],67:[67],91:[91,100],96:[96,100],108:[108],144:[144],
  153:[153],171:[171],187:[187],195:[195],197:[197,200],
};
export const recordTargets={
  49:[49],76:[76],85:[85],92:[92,100],94:[94,98,100],95:[95,98,100],
  97:[97,98,100],125:[125],127:[127],138:[138],181:[181],182:[182],183:[183],
  184:[184],185:[185],186:[186],188:[188],189:[189],
};
