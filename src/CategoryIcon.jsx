import {CATEGORY_ICONS,categoryIconKey,categoryPath} from './categoryIcons.js';
import './category-icons.css';

// Original open-centre arrow, rotated for income to keep both strokes identical.
export const flowArrow='M4.5 17 14.1 7.4H9a1.7 1.7 0 0 1 0-3.4h9.3A1.7 1.7 0 0 1 20 5.7V15a1.7 1.7 0 0 1-3.4 0V9.9L7 19.5A1.77 1.77 0 0 1 4.5 17Z';

export function LineIcon({path,size=22,className,reverse=false}) {
  return <svg className={className} width={size} height={size} viewBox="0 0 24 24"
    fill="none" stroke="currentColor" strokeWidth="1.55" strokeLinecap="round"
    strokeLinejoin="round" aria-hidden="true" focusable="false">
    <path d={path} transform={reverse?'rotate(180 12 12)':undefined}/>
  </svg>;
}

export function CategoryIcon({category,size=22,icon}) {
  return <LineIcon className="category-icon" path={categoryPath(category,icon)} size={size}/>;
}
export default CategoryIcon;

export function CategoryIconPicker({category,value='',onChange,expanded=false}) {
  const fallback = categoryIconKey(typeof category==='string' ? category : {...category,icon:undefined});
  const selected = Object.hasOwn(CATEGORY_ICONS,value) ? value : '';
  function choose(event,key) {
    const panel = event.currentTarget.closest('details');
    panel.open = false;
    panel.querySelector('summary').focus();
    onChange(key);
  }
  return <details className="category-icon-picker" open={expanded||undefined}>
    <summary>
      <CategoryIcon icon={selected || fallback}/>
      <span>分類圖示 · {selected ? CATEGORY_ICONS[selected] : '自動配對'}</span>
    </summary>
    <div role="group" aria-label="選擇分類圖示">
      <button type="button" className="icon-auto" aria-pressed={!selected} onClick={e=>choose(e,'')}>
        <CategoryIcon icon={fallback} size={19}/>自動配對
      </button>
      {Object.entries(CATEGORY_ICONS).map(([key,label])=>
        <button key={key} type="button" title={label} aria-label={label+'圖示'}
          aria-pressed={selected===key} onClick={e=>choose(e,key)}>
          <CategoryIcon icon={key}/>
        </button>
      )}
    </div>
  </details>;
}
