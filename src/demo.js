import {initial,today,shiftMonth,uid} from './core.js';

export function demoData() {
  const date=today(), m=date.slice(0,7), prev=shiftMonth(m,-1);
  const d=initial();
  d.version=6;
  const creditGroupId='bank:玉山銀行';
  d.accounts=[
    {id:'cash',name:'現金',type:'cash',opening:150000,archived:false},
    {id:'bank',name:'薪轉帳戶',type:'bank',bankName:'中國信託銀行',opening:3000000,archived:false},
    {id:'wallet',name:'電子錢包',type:'wallet',opening:50000,archived:false},
    {id:'card',name:'日常信用卡',type:'credit',opening:-280000,archived:false,creditGroupId},
    {id:'travel',name:'旅遊回饋卡',type:'credit',opening:-70000,archived:false,creditGroupId}
  ];
  d.cardGroups=[{id:creditGroupId,issuer:'玉山銀行',shared:true,day:15,limit:10000000,available:null,anchor:0}];
  d.cardBills=[
    {id:'card@'+prev,accountId:'card',month:prev,amount:3400000},
    {id:'card@'+m,accountId:'card',month:m,amount:280000},
    {id:'travel@'+m,accountId:'travel',month:m,amount:70000}
  ];
  d.records=[
    {type:'income',amount:5200000,date:m+'-01',category:'income-0',name:'每月薪資',method:'',accountId:'bank'},
    {type:'expense',amount:1600000,date:m+'-01',category:'expense-7',name:'房租',method:'轉帳',accountId:'bank'},
    {type:'expense',amount:18500,date,category:'expense-0',name:'一份喜歡的午餐',method:'電子支付',accountId:'wallet'},
    {type:'expense',amount:6500,date,category:'expense-1',name:'通勤交通',method:'電子支付',accountId:'wallet'},
    {type:'income',amount:800000,date,category:'income-3',name:'設計接案',method:'',accountId:'bank'},
    {type:'income',amount:5200000,date:prev+'-01',category:'income-0',name:'每月薪資',method:'',accountId:'bank'},
    {type:'expense',amount:3400000,date:prev+'-20',category:'expense-7',name:'上月生活花費',method:'信用卡',accountId:'card'}
  ].map(r=>({...r,id:uid(),note:''}));
  d.transfers=[
    {id:uid(),from:'bank',to:'wallet',amount:100000,date:m+'-01',note:'電子錢包儲值'},
    {id:uid(),from:'bank',to:'card',amount:3400000,date,note:'繳上月卡費',billMonth:prev}
  ];
  d.rules=[
    {id:uid(),type:'expense',amount:39000,category:'expense-4',name:'影音訂閱',note:'',method:'信用卡',accountId:'card',day:28,start:date,end:'',status:'active',processedThrough:date},
    {id:uid(),type:'income',amount:5200000,category:'income-0',name:'每月薪資',note:'',method:'',accountId:'bank',day:5,start:date,end:'',status:'active',processedThrough:date}
  ];
  return d;
}
