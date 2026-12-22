// 所有角色外觀與數值
const skinA = '#f0b98d', skinB = '#d9966a', skinC = '#f6cbaa';
const base = { bulk: 1, skin: skinA, hair: 'spiky', hairColor: '#2b2230', top: 'tee', topColor: '#ffffff', sleeve: 0.5, pants: '#39415a', legs: 'long', shoe: '#e9e4d8' };
const L = (o) => ({ ...base, ...o });

export const HEROES = {
  tiger: {
    name: '阿虎', tag: '夜市保全・力量型', hp: 110, speed: 3.1, power: 1.12,
    look: L({ bulk: 1.12, arm: 1.08, skin: skinB, hair: 'spiky', band: '#f4efe2', top: 'tank', topColor: '#d8342b', emblem: ['虎', '#ffd23e'], sleeve: 0, legs: 'shorts', pants: '#26304a', shoeType: 'slipper', shoe: '#2f7bd0', wrap: '#f4efe2', towel: '#f7f4ea', brow: 3.4 }),
  },
  chili: {
    name: '小辣', tag: '鹽酥雞攤主・速度型', hp: 95, speed: 3.7, power: 1,
    look: L({ bulk: 0.92, skin: skinC, hair: 'pony', hairColor: '#7a2230', top: 'crop', topColor: '#1f8f78', accent: '#ffd23e', sleeve: 0, pants: '#4a4238', shoe: '#e8503a', sole: '#ffffff', wrap: '#ffd23e', lashes: true, earring: '#ffd23e', lips: '#c94a55', belt: '#2b2230' }),
  },
};

const LINES = {
  hit: ['你幹嘛打我！', '我只是路過欸！', '喂！有事嗎？', '我的珍奶！', '你認錯人了吧？', '我要報警了喔！', '我招誰惹誰了？'],
  mad: ['看什麼看！', '你站住！', '有種別跑！', '欺負路人是不是！', '給我過來！'],
};
export const talk = (k) => LINES[k][Math.floor(Math.random() * LINES[k].length)];

export const FOES = {
  office: { name: '加班上班族', hp: 34, speed: 1.5, moves: ['eBag', 'ePunch'], pts: 100,
    look: L({ hair: 'slick', top: 'suit', topColor: '#48536e', sleeveColor: '#48536e', tie: '#c93a3a', sleeve: 1, pants: '#3b4459', shoe: '#2a2226', item: 'bag', calm: true }) },
  uncle: { name: '乘涼阿伯', hp: 40, speed: 1.2, moves: ['eSlap', 'eKick'], pts: 110,
    look: L({ skin: skinB, hair: 'bald', hairColor: '#8d8790', top: 'tank', topColor: '#f3f0e6', stain: true, sleeve: 0, belly: 8, legs: 'shorts', pants: '#6b7fa0', shoeType: 'slipper', shoe: '#2f7bd0', itemFar: 'fan', stubble: true, calm: true }) },
  auntie: { name: '買菜大嬸', hp: 38, speed: 1.75, moves: ['eSlap', 'eSlap2'], pts: 120,
    look: L({ skin: skinC, hair: 'perm', hairColor: '#8a4a9e', top: 'apron', topColor: '#f0a3b4', accent: '#3f8f5b', belly: 4, bulk: 1.05, pants: '#7a4b70', shoe: '#c23a52', lips: '#d3222a', earring: '#6fd0a4', itemFar: 'spatula' }) },
  gamer: { name: '通宵宅男', hp: 46, speed: 1.3, moves: ['ePunch', 'eCharge'], pts: 120,
    look: L({ skin: skinC, hair: 'bowl', bulk: 1.18, belly: 11, top: 'tee', topColor: '#f2b632', accent: '#2b2230', pants: '#5a6b4a', glasses: 'round', backpack: '#4c5c86', shoe: '#8a8f9c', calm: true }) },
  rider: { name: '趕單外送員', hp: 42, speed: 2.1, moves: ['eKick', 'eCharge'], pts: 140,
    look: L({ hair: 'helmet', hairColor: '#e8662a', top: 'jacket', topColor: '#2a8f96', accent: '#e9f26b', sleeve: 1, pants: '#2f323e', shoe: '#f0ede4', box: '#e8662a', glove: '#2b2a33' }) },
  hip: { name: '嘻哈青年', hp: 44, speed: 1.9, moves: ['eKick', 'ePunch', 'eCombo'], pts: 150,
    look: L({ skin: skinB, hair: 'cap', hairColor: '#7b3fa0', top: 'tee', topColor: '#ece8dc', accent: '#c93a3a', bulk: 1, pants: '#33405e', shoe: '#e8503a', sole: '#fff', earring: '#ffd23e' }) },
  gym: { name: '健身教練', hp: 95, speed: 1.3, moves: ['eSmash', 'ePunch', 'eCharge'], armor: 26, pts: 300,
    look: L({ scale: 1.14, bulk: 1.42, arm: 1.22, skin: '#c97f50', hair: 'buzz', top: 'tank', topColor: '#2b2a33', emblem: ['壯', '#e9f26b'], sleeve: 0, legs: 'shorts', pants: '#c93a3a', shoe: '#e9f26b', brow: 3.6, headScale: 0.94 }) },
};
export const BOSSES = [
  { name: '里長伯', title: '再吵我就廣播！', hp: 260, speed: 1.6, moves: ['eBag', 'eCharge', 'eShout'], armor: 30, pts: 1500, boss: true,
    look: L({ scale: 1.2, bulk: 1.22, belly: 9, skin: skinB, hair: 'bald', hairColor: '#4a4350', top: 'vest', topColor: '#e8662a', accent: '#f7f4c0', sleeveColor: '#f4f1ea', sleeve: 0.5, pants: '#3a4152', shoe: '#2a2226', item: 'mega', moustache: true, brow: 3.6 }) },
  { name: '角頭大哥', title: '這條街我罩的', hp: 320, speed: 1.9, moves: ['eCombo', 'eSmash', 'eCharge'], armor: 34, pts: 2200, boss: true,
    look: L({ scale: 1.22, bulk: 1.3, arm: 1.1, skin: skinB, hair: 'slick', top: 'suit', topColor: '#f0ebdc', sleeveColor: '#f0ebdc', chain: true, sleeve: 1, pants: '#e4decb', shoe: '#2a2226', glasses: 'shade', cig: true, stubble: true, brow: 3.4 }) },
  { name: '太極宗師', title: '年輕人，不講武德', hp: 340, speed: 2.1, moves: ['eChi', 'eCombo', 'eSlap2', 'eSmash'], armor: 30, pts: 2800, boss: true,
    look: L({ scale: 1.16, bulk: 1.05, skin: skinA, hair: 'topknot', hairColor: '#f0f0ea', beard: '#f0f0ea', top: 'changshan', topColor: '#3e4a8c', accent: '#f0d38a', sleeve: 1, sleeveColor: '#3e4a8c', pants: '#e8e2d2', shoe: '#2a2226', brow: 3.4 }) },
];
