// Keep the category ID and references in transactions and rules unchanged.
export function renameCategory(store,original,input){
 const name=input.trim();
 if(!name||name.length>40)throw Error('請輸入 1 至 40 字的分類名稱。');
 if(name===original.name)return;
 store.mutate(data=>{
  const item=data.categories.find(c=>c.id===original.id);
  if(!item||item.name!==original.name||item.type!==original.type)
   throw Error('分類已變更，請取消後重新選擇。');
  if(data.categories.some(c=>c.id!==item.id&&c.type===item.type&&c.name===name))
   throw Error('已有相同名稱的分類。');
  item.name=name;
 });
}
