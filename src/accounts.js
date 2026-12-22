import {ACCOUNT_TYPES, validAccount, validTransfer, today, uid, csvDocument, ruleUsesAccount, accountLabel} from './core.js';
import {integer, compact, amountToDecimal} from './amounts.js';

export {ACCOUNT_TYPES};

// Legacy ledgers show an empty cash account until a user first assigns an entry.
// Never infer an account from the payment method of a historical transaction.
export function accountsOf(data) {
  return data.accounts ?? [{id:'cash', name:'現金', type:'cash', opening:0, archived:false}];
}
export const transfersOf = data => data.transfers ?? [];

export function enableAccounts(data) {
  data.accounts = accountsOf(data);
  data.transfers = transfersOf(data);
  data.version = Math.max(4, data.version);
}

export function portfolio(data) {
  const list = accountsOf(data);
  const balances = new Map(list.map(a => [a.id, integer(a.opening)]));
  for (const row of data.records) {
    if (!row.accountId) continue;
    const delta = row.type === 'income' ? integer(row.amount) : -integer(row.amount);
    balances.set(row.accountId, balances.get(row.accountId) + delta);
  }
  for (const {from, to, amount} of transfersOf(data)) {
    balances.set(from, balances.get(from) - integer(amount));
    balances.set(to, balances.get(to) + integer(amount));
  }
  let assets = 0n, liabilities = 0n;
  const accounts = list.map(account => {
    const balance = balances.get(account.id);
    if (balance < 0n) liabilities -= balance;
    else assets += balance;
    return {...account, balance:compact(balance)};
  });
  return {accounts, assets:compact(assets), liabilities:compact(liabilities), net:compact(assets-liabilities)};
}

export function upsertAccount(data, account) {
  const list = accountsOf(data);
  const id = account.id ?? uid();
  const index = list.findIndex(a => a.id === id);
  const old = list[index];
  if (typeof account.name !== 'string' || !account.name.trim() || account.name.trim().length > 40)
    throw Error('請輸入 1 至 40 字的帳戶名稱。');
  const name = account.name.trim();
  if (list.some(a => a.id !== id && a.name === name)) throw Error('已有相同名稱的帳戶，請換個名稱。');
  if (old && old.type !== account.type) throw Error('已建立的帳戶不能更改類型。');
  const archived = old?.archived ?? false;
  if (account.archived !== undefined && account.archived !== archived) throw Error('請使用封存或恢復功能變更帳戶狀態。');
  const next = {id, name, type:account.type, opening:account.opening, archived};
  // Existing editors can omit the bank. Only an explicit empty choice clears it.
  const bankName = account.bankName === undefined ? old?.bankName : account.bankName;
  if (bankName !== undefined && bankName !== '') next.bankName = bankName;
  if (old?.creditGroupId) next.creditGroupId = old.creditGroupId;
  if (!validAccount(next)) throw Error('請確認帳戶類型與期初餘額。');
  if (!old && list.length >= 1000) throw Error('帳戶已達數量上限。');
  enableAccounts(data);
  if (old) data.accounts[index] = next;
  else data.accounts.push(next);
  return next;
}

export function setArchived(data, id, archived) {
  const list = accountsOf(data);
  const index = list.findIndex(a => a.id === id);
  if (index < 0 || typeof archived !== 'boolean') throw Error('請確認帳戶與封存狀態。');
  if (archived) {
    if (!list.some(a => !a.archived && a.id !== id)) throw Error('至少需保留一個可用帳戶。');
    const now = today();
    if (data.rules.some(r => r.accountId === id && ruleUsesAccount(r, now)))
      throw Error('請先改用其他帳戶或結束使用此帳戶的固定收支。');
  }
  enableAccounts(data);
  data.accounts[index].archived = archived;
}

export function upsertTransfer(data, transfer) {
  const {id = uid(), from, to, amount, date, note = ''} = transfer;
  const list = transfersOf(data);
  const index = list.findIndex(t => t.id === id);
  const old = list[index];
  if (from === to) throw Error('轉出與轉入帳戶不可相同。');
  const accounts = accountsOf(data);
  for (const [side, key] of [['from',from], ['to',to]]) {
    const account = accounts.find(a => a.id === key);
    if (!account || (account.archived && old?.[side] !== key)) throw Error('請選擇可用的帳戶。');
  }
  const next = {id, from, to, amount, date, note};
  if (transfer.billMonth !== undefined) {
    if (!data.cardBills?.some(b => b.accountId === to && b.month === transfer.billMonth))
      throw Error('找不到這張卡的指定帳單。');
    next.billMonth=transfer.billMonth;
  }
  if (!validTransfer(next, today())) throw Error('請確認轉帳金額、備註與日期，日期不可晚於今天。');
  if (!old && list.length >= 100000) throw Error('轉帳已達數量上限。');
  enableAccounts(data);
  if (old) data.transfers[index] = next;
  else data.transfers.push(next);
  return next;
}

export function removeTransfer(data, id) {
  const index = transfersOf(data).findIndex(t => t.id === id);
  if (index < 0) throw Error('此筆轉帳已不存在，請重新整理。');
  data.transfers.splice(index,1);
}

export function transferCsv(data) {
  const accounts = new Map(accountsOf(data).map(a => [a.id,a]));
  return csvDocument([
    ['日期','類型','轉出帳戶','轉入帳戶','金額 TWD','備註','帳單月份'],
    ...transfersOf(data).slice().sort((a,b) => a.date.localeCompare(b.date)).map(t => [
      t.date, accounts.get(t.to).type === 'credit' ? '信用卡還款' : '轉帳',
      accountLabel(accounts.get(t.from)), accountLabel(accounts.get(t.to)), amountToDecimal(t.amount,true), t.note,t.billMonth||''
    ])
  ]);
}
