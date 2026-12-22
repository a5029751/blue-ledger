// Deposit institutions ordered by Taiwan financial institution code.
// Source: https://www.cdic.gov.tw/main_ch/docdetail.aspx?docid=1760&pid=9&uid=35
// Keep the deposit list separate from credit-card issuers.
export const DEPOSIT_BANKS = [
 ['004','臺灣銀行'], ['005','臺灣土地銀行'], ['006','合作金庫銀行'],
 ['007','第一銀行'], ['008','華南銀行'], ['009','彰化銀行'],
 ['011','上海商銀'], ['012','台北富邦銀行'], ['013','國泰世華銀行'],
 ['016','高雄銀行'], ['017','兆豐銀行'], ['018','全國農業金庫'],
 ['021','花旗（台灣）銀行'], ['048','王道銀行'], ['050','臺灣中小企業銀行'],
 ['052','渣打銀行'], ['053','台中銀行'], ['054','京城銀行'],
 ['081','滙豐銀行'], ['101','瑞興銀行'], ['102','華泰銀行'],
 ['103','新光銀行'], ['108','陽信銀行'], ['118','板信銀行'],
 ['147','三信商銀'], ['700','中華郵政','郵局'], ['803','聯邦銀行'],
 ['805','遠東商銀'], ['806','元大銀行'], ['807','永豐銀行'],
 ['808','玉山銀行'], ['809','凱基銀行'], ['810','星展銀行'],
 ['812','台新銀行'], ['816','安泰銀行'], ['822','中國信託銀行'],
 ['823','將來銀行'], ['824','連線銀行','LINE Bank'], ['826','樂天國際銀行'],
];

// Native pickers can ignore option CSS. Give each digit one CJK character cell
// in the display label only, keeping three-digit identifiers and stored names intact.
export function bankOptionLabel(code,bank,alias){
 const digits=code.replace(/[0-9]/g,d=>'０１２３４５６７８９'[d]);
 return digits+'\u2002'+bank+(alias?'（'+alias+'）':'');
}

export function bankAccountName(bank,accounts,exceptId){
 if(!bank)return '';
 const used=new Set(accounts.filter(a=>!exceptId||a.id!==exceptId).map(a=>a.name));
 if(!used.has(bank))return bank;
 for(let i=2;;i++){
  const suffix=' '+i;
  const base=bank.slice(0,40-suffix.length).replace(/[\uD800-\uDBFF]$/,'').trimEnd();
  if(!used.has(base+suffix))return base+suffix;
 }
}
