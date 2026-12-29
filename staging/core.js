import {validFx,validRates} from './fx.js';
import {integer,compact,validAmount,amountToDecimal,MAX_AMOUNT_DIGITS} from './amounts.js';
export {cents,money} from './amounts.js';
export const TYPES=['expense','income'];
export const names={expense:['餐飲','交通','購物','生活用品','娛樂','醫療','教育','居住','水電瓦斯','通訊','保險','人情禮物','其他'],income:['薪資','獎金','兼職','接案','利息','禮金','津貼','租金','其他收入']};
export const uid=()=>crypto.randomUUID();
export function today(){return new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Taipei',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());}
export function validDate(s){if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s)||s<'1900-01-01'||s>'2200-12-31')return false;const date=new Date(s+'T00:00:00Z');return Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===s;}
export function initial(){return {version:1,records:[],rules:[],skipped:[],categories:TYPES.flatMap(type=>names[type].map((name,i)=>({id:type+'-'+i,name,type,archived:false})))};}
export function dueDate(month,day){const [y,m]=month.split('-').map(Number);return `${month}-${String(Math.min(day,new Date(Date.UTC(y,m,0)).getUTCDate())).padStart(2,'0')}`;}
export function shiftMonth(m,n){const [y,mo]=m.split('-').map(Number);const d=new Date(Date.UTC(y,mo-1+n,1));return d.toISOString().slice(0,7);}
export function occurrences(rule,from,to){let out=[];if(from>to)return out;for(let m=from.slice(0,7);m<=to.slice(0,7);m=shiftMonth(m,1)){if(rule.annualMonth!==undefined&&Number(m.slice(5))!==rule.annualMonth)continue;const date=dueDate(m,rule.day);if(date>=from&&date<=to&&date>=rule.start&&(!rule.end||date<=rule.end))out.push(date);}return out;}
export function synchronize(data,now){const seen=new Set([...data.skipped,...data.records.map(r=>r.occurrence).filter(Boolean)]);let count=0;for(const rule of data.rules){if(rule.status!=='active')continue;const from=rule.processedThrough||rule.start;for(const date of occurrences(rule,from,now)){if(rule.processedThrough&&date<=rule.processedThrough)continue;const key=rule.id+'@'+date;if(!seen.has(key)){data.records.push({id:uid(),type:rule.type,amount:rule.amount,date,category:rule.category,name:rule.name,note:rule.note||'',method:rule.method||'',...(rule.accountId?{accountId:rule.accountId}:{}),...(rule.fx?{fx:structuredClone(rule.fx)}:{}),ruleId:rule.id,occurrence:key});seen.add(key);count++;}}if(!rule.processedThrough||rule.processedThrough<now)rule.processedThrough=now;}return count;}
export function removeRecord(data,id){const row=data.records.find(r=>r.id===id);if(row?.occurrence&&!data.skipped.includes(row.occurrence))data.skipped.push(row.occurrence);data.records=data.records.filter(r=>r.id!==id);}
export function removeRule(data,id){
 if(!data.rules.some(r=>r.id===id))throw Error('此固定規則已不存在，請重新整理。');
 data.rules=data.rules.filter(r=>r.id!==id);
 for(const row of data.records){if(row.ruleId===id){delete row.ruleId;delete row.occurrence;row.recurring=true;}}
 data.skipped=data.skipped.filter(key=>!key.startsWith(id+'@'));
}
export function total(rows){let income=0n,expense=0n;for(const r of rows){if(r.type==='income')income+=integer(r.amount);else expense+=integer(r.amount);}return {income:compact(income),expense:compact(expense),balance:compact(income-expense)};}
export const monthRows=(data,m)=>data.records.filter(r=>r.date.startsWith(m));
export function upcoming(data,m,now){return data.rules.filter(r=>r.status==='active').flatMap(r=>occurrences(r,m+'-01',dueDate(m,31)).filter(d=>d>now).map(date=>({...r,date}))).sort((a,b)=>a.date.localeCompare(b.date));}
export const ACCOUNT_TYPES = Object.freeze({
  cash:'現金', bank:'銀行存款', wallet:'電子支付', credit:'信用卡', investment:'投資', other:'其他資產'
});
const str = (x,max=200) => typeof x === 'string' && x.length <= max;
const validId = id => str(id) && !!id.trim();
export function accountLabel(a){
  return a.bankName && !a.name.includes(a.bankName) ? a.bankName+' · '+a.name : a.name;
}
function validOpening(n) {
  if (typeof n === 'number') return Number.isSafeInteger(n);
  return typeof n === 'string' && (n === '0' || validAmount(n.startsWith('-') ? n.slice(1) : n));
}
export function validAccount(a) {
  return a && validId(a.id) && str(a.name,40) && a.name.trim() === a.name && !!a.name &&
    typeof a.type === 'string' && Object.hasOwn(ACCOUNT_TYPES,a.type) &&
    (a.bankName === undefined || (a.type === 'bank' && str(a.bankName,40) && !!a.bankName &&
      a.bankName === a.bankName.trim() && a.bankName !== ':custom:')) &&
    (a.creditGroupId === undefined || (a.type === 'credit' && str(a.creditGroupId,205) && !!a.creditGroupId)) &&
    validOpening(a.opening) && typeof a.archived === 'boolean';
}
const validBillMonth = m => str(m,7) && /^\d{4}-(0[1-9]|1[0-2])$/.test(m) && m >= '1900-01' && m <= '2200-12';
export function validTransfer(t,now) {
  return t && validId(t.id) && validId(t.from) && validId(t.to) && t.from !== t.to &&
    (t.billMonth === undefined || validBillMonth(t.billMonth)) &&
    validAmount(t.amount) && validDate(t.date) && t.date <= now && str(t.note,500);
}
const nonnegativeAmount = n => n === 0 || n === '0' || validAmount(n);
function validAnchor(value) {
  // A balance may aggregate many individual amounts and exceed the per-entry limit.
  if (typeof value === 'number') return Number.isSafeInteger(value);
  if (typeof value !== 'string') return false;
  const digits = value.startsWith('-') ? value.slice(1) : value;
  return value === '0' || (digits.length <= MAX_AMOUNT_DIGITS+12 && /^[1-9]\d*$/.test(digits));
}
function validCardData(data,accounts) {
  if (data.version < 6) {
    return data.cardGroups === undefined && data.cardBills === undefined &&
      !data.accounts?.some(a => a.creditGroupId !== undefined) &&
      !data.transfers?.some(t => t.billMonth !== undefined);
  }
  if (!Array.isArray(data.cardGroups) || data.cardGroups.length > accounts.size ||
      !Array.isArray(data.cardBills) || data.cardBills.length > 100000) return false;
  const members = new Map();
  for (const account of accounts.values()) {
    const key = account.creditGroupId;
    if (key === undefined) continue;
    if (!members.has(key)) members.set(key,[]);
    members.get(key).push(account.id);
  }
  for (const group of data.cardGroups) {
    const ids = members.get(group?.id);
    if (!ids || !str(group.issuer,40) || !group.issuer || group.issuer.trim() !== group.issuer ||
        typeof group.shared !== 'boolean' ||
        (group.shared ? group.id !== 'bank:'+group.issuer : ids.length !== 1 || group.id !== 'solo:'+ids[0]) ||
        (group.day !== null && (!Number.isInteger(group.day) || group.day < 1 || group.day > 31)) ||
        (group.limit !== null && !validAmount(group.limit)) ||
        (group.available !== null && !nonnegativeAmount(group.available)) ||
        !validAnchor(group.anchor)) return false;
    if (group.available === null ? integer(group.anchor) !== 0n :
        group.limit !== null && integer(group.available) > integer(group.limit)) return false;
    members.delete(group.id);
  }
  if (members.size) return false;
  const bills = new Set();
  for (const bill of data.cardBills) {
    if (!accounts.get(bill?.accountId)?.creditGroupId || !validBillMonth(bill.month) ||
        bill.id !== bill.accountId+'@'+bill.month || bills.has(bill.id) || !nonnegativeAmount(bill.amount)) return false;
    bills.add(bill.id);
  }
  return data.transfers.every(t => t.billMonth === undefined || bills.has(t.to+'@'+t.billMonth));
}
// A paused rule may resume. An expired rule with unprocessed dates must catch up first.
export function ruleUsesAccount(r,now) {
  return r.status !== 'ended' && !(r.end && r.end < now && (r.status === 'paused' || r.processedThrough >= r.end));
}

export function validate(data) {
  const fail = () => {throw Error('備份格式或內容不正確，原資料未變更。');};
  if (!data || ![1,2,3,4,5,6].includes(data.version) ||
      !['records','rules','categories','skipped'].every(k => Array.isArray(data[k])) ||
      data.records.length > 100000 || data.rules.length > 2000 || data.categories.length > 1000) fail();
  if (data.rates !== undefined && (!validRates(data.rates) || data.version < 3)) fail();
  const accounts = new Map();
  const now = data.version >= 4 ? today() : '';
  if (data.version >= 4) {
    if (!Array.isArray(data.accounts) || !data.accounts.length || data.accounts.length > 1000 ||
        !Array.isArray(data.transfers) || data.transfers.length > 100000) fail();
    const names = new Set();
    for (const a of data.accounts) {
      if (!validAccount(a) || accounts.has(a.id) || names.has(a.name)) fail();
      accounts.set(a.id,a);
      names.add(a.name);
    }
    if (!data.accounts.some(a => !a.archived)) fail();
    const ids = new Set();
    for (const t of data.transfers) {
      if (!validTransfer(t,now) || !accounts.has(t.from) || !accounts.has(t.to) || ids.has(t.id)) fail();
      ids.add(t.id);
    }
  } else if (data.accounts !== undefined || data.transfers !== undefined) fail();
  if (!validCardData(data,accounts)) fail();
  const categories = new Map();
  for (const c of data.categories) {
    if (!c || !str(c.id) || !c.id || categories.has(c.id) || !str(c.name,40) || !c.name.trim() ||
        !TYPES.includes(c.type) || typeof c.archived !== 'boolean' ||
        (c.icon !== undefined && (!str(c.icon,48) || !/^[a-zA-Z][a-zA-Z0-9-]*$/.test(c.icon)))) fail();
    categories.set(c.id,c.type);
  }
  const common = r => r && str(r.id) && r.id && TYPES.includes(r.type) &&
    validAmount(r.amount) && (data.version >= 2 || typeof r.amount === 'number') &&
    (r.recurring === undefined || typeof r.recurring === 'boolean') &&
    (r.fx === undefined || (data.version >= 3 && validFx(r.fx,r.amount))) &&
    (r.accountId === undefined || accounts.has(r.accountId)) &&
    categories.get(r.category) === r.type && str(r.name,80) && str(r.note,500) && str(r.method,40);
  const ruleIds = new Set();
  for (const r of data.rules) {
    if (r?.annualMonth !== undefined && (data.version < 5 || !Number.isInteger(r.annualMonth) || r.annualMonth < 1 || r.annualMonth > 12)) fail();
    if (!common(r) || ruleIds.has(r.id) || !validDate(r.start) ||
        (r.end && (!validDate(r.end) || r.end < r.start)) || !Number.isInteger(r.day) || r.day < 1 || r.day > 31 ||
        !['active','paused','ended'].includes(r.status) || (r.processedThrough && !validDate(r.processedThrough)) ||
        (accounts.get(r.accountId)?.archived && ruleUsesAccount(r,now))) fail();
    ruleIds.add(r.id);
  }
  const recordIds = new Set(), occurrencesSeen = new Set();
  for (const r of data.records) {
    if (!common(r) || recordIds.has(r.id) || !validDate(r.date)) fail();
    recordIds.add(r.id);
    if (r.ruleId || r.occurrence) {
      if (!ruleIds.has(r.ruleId) || !str(r.occurrence) || !r.occurrence.startsWith(r.ruleId+'@') ||
          !validDate(r.occurrence.slice(r.ruleId.length+1)) || occurrencesSeen.has(r.occurrence)) fail();
      occurrencesSeen.add(r.occurrence);
    }
  }
  if (data.skipped.some(k => !str(k) || !k.includes('@') || !validDate(k.slice(k.lastIndexOf('@')+1))) ||
      new Set(data.skipped).size !== data.skipped.length || data.skipped.some(k => occurrencesSeen.has(k))) fail();
  return data;
}

export function csvDocument(rows) {
  const escape = s => '"'+String(s??'').replace(/^[=+@\-\t\r\n]/,"'$&").replaceAll('"','""')+'"';
  return '\ufeff'+rows.map(row => row.map(escape).join(',')).join('\r\n');
}
export function csv(data) {
  const accounts = new Map((data.accounts || []).map(a => [a.id,accountLabel(a)]));
  const categories = new Map(data.categories.map(c => [c.id,c.name]));
  return csvDocument([
    ['日期','類型','分類','項目','金額 TWD','付款方式','備註','固定收支','原幣','原幣金額','台幣匯率','匯率類型','掛牌時間','匯率來源','帳戶'],
    ...data.records.slice().sort((a,b) => a.date.localeCompare(b.date)).map(r => [
      r.date,r.type === 'income' ? '收入' : '支出',categories.get(r.category) || '',r.name,
      amountToDecimal(r.amount,true),r.method,r.note,r.ruleId || r.recurring ? '是' : '否',
      r.fx?.currency || 'TWD',amountToDecimal(r.fx?.amount || r.amount,true),
      r.fx?.rate || '1',r.fx?.kind || '',r.fx?.quotedAt || '',r.fx?.source || '',accounts.get(r.accountId) || '未指定'
    ])
  ]);
}
