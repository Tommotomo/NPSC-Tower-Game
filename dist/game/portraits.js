// Canonical originals and their local WebP copies from the Tower Atlas.
const portraits = [
  ["차무연", "npc-01.webp", "https://i.ibb.co/8n1nqvBZ/1.png"],
  ["사현서", "npc-02.webp", "https://i.ibb.co/Hpdcjfr5/2.png"],
  ["사현우", "npc-03.webp", "https://i.ibb.co/1tXwTwVy/3.png"],
  ["원새벽", "npc-04.webp", "https://i.ibb.co/xtxgfnRf/4.png"],
  ["사공묵", "npc-05.webp", "https://i.ibb.co/dw0w4JHC/16.png"],
  ["백해든", "npc-06.webp", "https://i.ibb.co/S779W0jW/18.png"],
  ["위재이", "npc-07.webp", "https://i.ibb.co/q3PpCNQ7/17.png"],
  ["편도아", "npc-08.webp", "https://i.ibb.co/HLjh221X/5.png"],
  ["단우주", "npc-09.webp", "https://i.ibb.co/mrmwSc7d/7.png"],
  ["하늘", "npc-10.webp", "https://i.ibb.co/fYs0qKgS/15.png"],
  ["남라온", "npc-11.webp", "https://i.ibb.co/93rmW7St/9.png"],
  ["채이레", "npc-12.webp", "https://i.ibb.co/2084X54H/13.png"],
  ["도의현", "npc-13.webp", "https://i.ibb.co/6c6rjQPH/0273c13b-1280-4440-b4a9-26e2e9f3e08e.png"],
  ["위새봄", "npc-14.webp", "https://i.ibb.co/LD6gZmbT/14.png"],
  ["해원결", "npc-15.webp", "https://i.ibb.co/0p2xVCkQ/8.png"],
  ["천태율", "npc-16.webp", "https://i.ibb.co/Kp2cXy34/21.png"],
  ["권파도", "npc-17.webp", "https://i.ibb.co/BM9q0Xn/22.png"],
  ["연혜성", "npc-18.webp", "https://i.ibb.co/VYZfqL7v/12.png"],
  ["주연호", "npc-19.webp", "https://i.ibb.co/21S8Q8sR/11.png"],
  ["태사랑", "npc-20.webp", "https://i.ibb.co/dJH0nYBT/10.png"],
  ["명이한", "npc-21.webp", "https://i.ibb.co/RTJzK8Zj/27.png"],
  ["탁나비", "npc-22.webp", "https://i.ibb.co/Q34qh92x/26.png"],
  ["남궁헌", "npc-23.webp", "https://i.ibb.co/M56GpyCY/23.png"],
  ["강서하", "npc-24.webp", "https://i.ibb.co/fzLZgtWW/25.png"],
  ["모세", "npc-25.webp", "https://i.ibb.co/TB8Cj5YF/20.png"],
  ["미리암", "npc-26.webp", "https://i.ibb.co/nqLq8xtd/6.png"],
  ["카인", "npc-27.webp", "https://i.ibb.co/wFRCsYNX/19.png"],
];
// 도시록에 새로 올린 인물 가운데 아직 그림이 없는 사람. 그림이 오기 전까지 실루엣을 쓴다.
export const PORTRAIT_PENDING = Object.freeze(['윤가람']);
export const NPC_PORTRAITS = Object.freeze(Object.fromEntries(portraits.map(([name,,source])=>[name,source])));
export const EXTRA_NPC_PORTRAIT = './assets/portraits/npc-extra-silhouette.webp';
const localImages = new Map(portraits.map(([,file,source])=>[source,"./assets/portraits/"+file]));
export const localNpcPortrait = source => localImages.get(source) || "";

export function npcPortraitUrl(name) {
  if (typeof name !== 'string') return '';
  const key = name.trim().replace(/^[「『"']|[」』"']$/gu, '');
  return Object.hasOwn(NPC_PORTRAITS, key) ? NPC_PORTRAITS[key] : '';
}
