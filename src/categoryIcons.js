import {names} from './core.js';

// Original Pocketa line drawings. Only these fixed paths ever enter the SVG.
const drawings = {
  food: ['餐飲', 'M3.5 2.6c-1.9-.8-1.5 2.5-.1 5a15.2 15.2 0 0 0 5.3 5l1.7-.5 8.5 8.9a1.5 1.5 0 0 0 2.1-2.2L3.5 2.6ZM9 14.4 3 19a1.5 1.5 0 0 0 2.1 2.1l5.3-6M16.4 2.3l-4.5 4.5a3.5 3.5 0 0 0-1 2.6M21.7 7.6l-4.5 4.5a3.5 3.5 0 0 1-2.6 1M18.2 4l-4.4 4.4M20 5.8l-4.4 4.4'],
  transit: ['交通', 'M4 15.5V6q0-3.5 8-3.5T20 6v9.5q0 3-3 3H7q-3 0-3-3ZM4 7h16M4 13h16M12 7v6M7.5 15.8h1M15.5 15.8h1M7 18.5v2.8M17 18.5v2.8'],
  shopping: ['購物', 'M5 7.5h14l1.5 11.6a2 2 0 0 1-2 2.2h-13a2 2 0 0 1-2-2.2L5 7.5ZM8.4 10V6.4a3.6 3.6 0 0 1 7.2 0V10'],
  supplies: ['生活用品', 'M6 10a3 3 0 0 1 3-3h3a3 3 0 0 1 3 3v9a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2ZM6 12h9M6 17h9M10.5 7V3M7.5 3h7l2 1.5M19 8v4M17 10h4'],
  fun: ['娛樂', 'M7 6h10c2.3 0 3.4 2.4 4 6l.7 4.7c.4 3-2.5 4.2-4.4 2.2L14.6 16H9.4l-2.7 2.9c-1.9 2-4.8.8-4.4-2.2L3 12c.6-3.6 1.7-6 4-6ZM8 9v4M6 11h4M15 12h.3M17.5 10h.3'],
  health: ['醫療', 'M9 3h6v6h6v6h-6v6H9v-6H3V9h6Z'],
  education: ['教育', 'M12 7Q8 4 2.5 5v14Q8 18 12 21q4-3 9.5-2V5Q16 4 12 7Zm0 0v14M6 9l2.5.6M6 12.5l2.5.6M18 9l-2.5.6'],
  home: ['居住', 'M2 11 11 3a1.5 1.5 0 0 1 2 0l9 8M5 9v10a2 2 0 0 0 2 2h3v-7h4v7h3a2 2 0 0 0 2-2V9'],
  utilities: ['水電瓦斯', 'M12 2S4.5 10 4.5 14a7.5 7.5 0 0 0 15 0C19.5 10 12 2 12 2Zm1 6.5-4 5h5.5L11 18'],
  phone: ['通訊', 'M8 2.5h8a2.5 2.5 0 0 1 2.5 2.5v14a2.5 2.5 0 0 1-2.5 2.5H8A2.5 2.5 0 0 1 5.5 19V5A2.5 2.5 0 0 1 8 2.5ZM10 5h4M11 18.5h2'],
  shield: ['保險', 'M12 2.3Q8 5 4 5v5q0 7.4 8 11.7 8-4.3 8-11.7V5q-4 0-8-2.7ZM8.5 11.5l2.4 2.4 4.8-5'],
  gift: ['人情禮物', 'M3 7.5h18v4H3ZM4.5 11.5V21h15v-9.5M12 7.5V21m0-13.5C4.5 8 5 1 9 3q1.8.9 3 4.5Zm0 0C19.5 8 19 1 15 3q-1.8.9-3 4.5Z'],
  other: ['其他', 'M12 2.8a9.2 9.2 0 1 1 0 18.4 9.2 9.2 0 1 1 0-18.4ZM7.4 12h.7m3.5 0h.8m3.5 0h.7'],
  salary: ['薪資', 'M3 9.5V7q0-2 2-2h4l2-2h3l2 2h3q2 0 2 2v2.5l-7 2v2h-4v-2Zm1 2V18q0 2 2 2h12q2 0 2-2v-6.5M10 11.5h4'],
  bonus: ['獎金', 'M6.5 3h11v4c0 5-3 7.5-5.5 7.5S6.5 12 6.5 7ZM6.5 5H2.7q0 6 5.1 6.5M17.5 5h3.8q0 6-5.1 6.5M12 14.5V18M8 21l1-3h6l1 3Z'],
  partTime: ['兼職', 'M12 2.8a9.2 9.2 0 1 1 0 18.4 9.2 9.2 0 1 1 0-18.4ZM12 6.5V12l4 2.3'],
  freelance: ['接案', 'M4.5 15.5V6q0-1.8 2-1.8h11q2 0 2 1.8v9.5M2 16h20l-1 2.5q-.5 1.2-2 1.2H5q-1.5 0-2-1.2ZM9 8l-2 2 2 2M15 8l2 2-2 2'],
  interest: ['利息', 'M5 19 19 5M7 3.5a3.5 3.5 0 1 1 0 7 3.5 3.5 0 1 1 0-7ZM17 13.5a3.5 3.5 0 1 1 0 7 3.5 3.5 0 1 1 0-7Z'],
  redEnvelope: ['禮金', 'M5 4.5q0-2 2-2h10q2 0 2 2v15q0 2-2 2H7q-2 0-2-2ZM5 6l5.3 3.7M19 6l-5.3 3.7M12 9a2.4 2.4 0 1 1 0 4.8A2.4 2.4 0 1 1 12 9Z'],
  allowance: ['津貼', 'M3 8q0-2 2-2l12-3v5M3 8h16q1.5 0 1.5 1.5v9q0 2-2 2H5q-2 0-2-2Zm17.5 4h-4a2.5 2.5 0 0 0 0 5h4M16.6 14.5h.3'],
  rent: ['租金', 'M10.2 10.1a5.8 5.8 0 1 1 3.9 3.6l-2.4 2.4H9.3v2.5H7V21H2.6v-3.4ZM17 6.7a.7.7 0 1 1 0 1.4.7.7 0 1 1 0-1.4Z'],
  otherIncome: ['其他收入', 'M12 2.8a9.2 9.2 0 1 1 0 18.4 9.2 9.2 0 1 1 0-18.4ZM12 7.5v9M7.5 12h9'],
  tag: ['標籤', 'M3 4.5Q3 3 4.5 3H12l9 9q1.2 1.2 0 2.4L14.4 21q-1.2 1.2-2.4 0L3 12ZM8 6.6a1.4 1.4 0 1 1 0 2.8 1.4 1.4 0 1 1 0-2.8Z'],
  pet: ['寵物', 'M6.5 14.5Q12 7 17.5 14.5c3.4 4-.3 7.5-3.3 6q-2.2-1-4.4 0c-3 1.5-6.7-2-3.3-6ZM4.1 8a1.6 2.2-20 1 1 1.4 4.1A1.6 2.2-20 1 1 4.1 8ZM9 3.1a1.8 2.5 0 1 1 0 5 1.8 2.5 0 1 1 0-5Zm6 0a1.8 2.5 0 1 1 0 5 1.8 2.5 0 1 1 0-5Zm4.9 4.9a1.6 2.2 20 1 0-1.4 4.1A1.6 2.2 20 1 0 19.9 8Z'],
  travel: ['旅遊', 'M10.5 5.5Q10.5 2 12 2t1.5 3.5V9l8 5v2l-8-2.5V18l2.5 2v1.5l-4-1-4 1V20l2.5-2v-4.5l-8 2.5v-2l8-5Z'],
  sport: ['運動', 'M7.5 5v14h-3V5ZM16.5 5v14h3V5ZM7.5 10.5h9m-9 3h9M4.5 8h-2v8h2M19.5 8h2v8h-2'],
  coffee: ['咖啡', 'M3 8h13v4.5Q16 18 9.5 18T3 12.5ZM16 9h2.5a3 3 0 0 1 0 6h-3M3 21h15M8 2.5q-1 1.5 0 3M12 2.5q-1 1.5 0 3'],
  fuel: ['加油', 'M3 21h12M5 21V5q0-2 2-2h5q2 0 2 2v16M5 10h9M14 13q3 0 3 2v2q0 2 1.8 2t1.7-2V8L17 4.5M20.5 10q-3.5 0-2-4'],
  investment: ['投資', 'M3 3v17h18M6.5 14l4-4 3 2 7-7M15.5 5h5v5'],
  groceries: ['生鮮雜貨', 'M2.5 4h3L8 16h10.5l3-9H6.2M9.5 18.5a1.5 1.5 0 1 1 0 3 1.5 1.5 0 1 1 0-3ZM18 18.5a1.5 1.5 0 1 1 0 3 1.5 1.5 0 1 1 0-3Z'],
  subscription: ['訂閱', 'M4 9a8.5 8.5 0 0 1 14-3l2 2M20 3v5h-5m5 7a8.5 8.5 0 0 1-14 3l-2-2M4 21v-5h5'],
  charity: ['捐款', 'M12 20.5C10.5 19 2.5 14 2.5 8.7c0-5.4 6.4-7.1 9.5-2.6 3.1-4.5 9.5-2.8 9.5 2.6 0 5.3-8 10.3-9.5 11.8Z']
};

export const CATEGORY_ICONS = Object.freeze(Object.fromEntries(
  Object.entries(drawings).map(([key,[label]]) => [key,label])
));
const byName = new Map(Object.entries(CATEGORY_ICONS).map(([key,label]) => [label,key]));
const byId = new Map(Object.entries(names).flatMap(([type,labels]) =>
  labels.map((label,i) => [type+'-'+i,byName.get(label)])
));
const known = key => typeof key === 'string' && Object.prototype.hasOwnProperty.call(drawings,key);

export function categoryIconKey(category,icon) {
  if (known(icon)) return icon;
  if (known(category?.icon)) return category.icon;
  return byId.get(category?.id ?? category) || byName.get(category?.name ?? category) || 'tag';
}

export function categoryPath(category,icon) {
  return drawings[categoryIconKey(category,icon)][1];
}
