// Canonical NPC portraits sourced from https://nnzip.github.io/srb-files/
export const NPC_PORTRAITS = Object.freeze({
  차무연: 'https://i.ibb.co/8n1nqvBZ/1.png',
  사현서: 'https://i.ibb.co/Hpdcjfr5/2.png',
  사현우: 'https://i.ibb.co/1tXwTwVy/3.png',
  원새벽: 'https://i.ibb.co/xtxgfnRf/4.png',
  사공묵: 'https://i.ibb.co/dw0w4JHC/16.png',
  백해든: 'https://i.ibb.co/S779W0jW/18.png',
  위재이: 'https://i.ibb.co/q3PpCNQ7/17.png',
  편도아: 'https://i.ibb.co/HLjh221X/5.png',
  단우주: 'https://i.ibb.co/mrmwSc7d/7.png',
  하늘: 'https://i.ibb.co/fYs0qKgS/15.png',
  남라온: 'https://i.ibb.co/93rmW7St/9.png',
  채이레: 'https://i.ibb.co/2084X54H/13.png',
  도의현: 'https://i.ibb.co/6c6rjQPH/0273c13b-1280-4440-b4a9-26e2e9f3e08e.png',
  위새봄: 'https://i.ibb.co/LD6gZmbT/14.png',
  해원결: 'https://i.ibb.co/0p2xVCkQ/8.png',
  천태율: 'https://i.ibb.co/Kp2cXy34/21.png',
  권파도: 'https://i.ibb.co/BM9q0Xn/22.png',
  연혜성: 'https://i.ibb.co/VYZfqL7v/12.png',
  주연호: 'https://i.ibb.co/21S8Q8sR/11.png',
  태사랑: 'https://i.ibb.co/dJH0nYBT/10.png',
  명이한: 'https://i.ibb.co/RTJzK8Zj/27.png',
  탁나비: 'https://i.ibb.co/Q34qh92x/26.png',
  남궁헌: 'https://i.ibb.co/M56GpyCY/23.png',
  강서하: 'https://i.ibb.co/fzLZgtWW/25.png',
  모세: 'https://i.ibb.co/TB8Cj5YF/20.png',
  미리암: 'https://i.ibb.co/nqLq8xtd/6.png',
  카인: 'https://i.ibb.co/wFRCsYNX/19.png',
});

export function npcPortraitUrl(name) {
  if (typeof name !== 'string') return '';
  const key = name.trim().replace(/^[「『"']|[」』"']$/gu, '');
  return Object.hasOwn(NPC_PORTRAITS, key) ? NPC_PORTRAITS[key] : '';
}
