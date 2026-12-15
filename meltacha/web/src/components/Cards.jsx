// כרטיס מוצר (פריט בארון) וכרטיס לוק – בסגנון רשת מוצרים של חנות
import Photo from './Photo';
import Icon from './Icon';
import { shortDate, itemPhoto, statOf } from '../lib/closet';

// תווית מחמאות – כמו תווית "מבצע" בפינה של מוצר
export function ComplimentTag({ count, className = '' }) {
  if (!count) return null;
  return (
    <span className={`inline-flex items-center gap-1 bg-tag px-2 py-1 text-xs font-medium text-tag-ink num ${className}`} title={`${count} מחמאות`}>
      <Icon name="heart" size={12} filled />
      {count}
    </span>
  );
}

export function wornText(n) {
  if (!n) return 'עוד לא נלבש';
  if (n === 1) return 'נלבש פעם אחת';
  return `נלבש ${n} פעמים`;
}

export function ProductCard({ item, outfits, stats, eager }) {
  const ph = itemPhoto(item, outfits);
  const s = statOf(stats, item.id);
  return (
    <a href={`#/item/${item.id}`} className="group block">
      <div className="relative">
        <Photo outfitId={ph?.outfitId} box={ph?.box} alt={item.name} eager={eager} className="transition-transform duration-700 ease-out-expo" />
        <ComplimentTag count={s.compliments} className="absolute top-2 right-2" />
      </div>
      <div className="mt-2.5 space-y-0.5 px-0.5">
        <p className="text-[0.9375rem] font-medium leading-snug group-hover:underline underline-offset-4 decoration-1">{item.name}</p>
        <p className="text-[0.8125rem] text-muted">
          {[item.color, item.brand].filter(Boolean).join(' · ')}
        </p>
        <p className="text-[0.8125rem] num">{wornText(s.worn)}</p>
      </div>
    </a>
  );
}

export function LookCard({ outfit, eager }) {
  return (
    <a href={`#/look/${outfit.id}`} className="group block">
      <div className="relative">
        <Photo outfitId={outfit.photo ? outfit.id : ''} alt={`לוק ${shortDate(outfit.date)}`} eager={eager} />
        <ComplimentTag count={outfit.compliments.length} className="absolute top-2 right-2" />
      </div>
      <div className="mt-2.5 flex items-baseline justify-between gap-2 px-0.5">
        <p className="truncate text-[0.9375rem] font-medium group-hover:underline underline-offset-4 decoration-1">{outfit.occasion || 'לוק'}</p>
        <p className="flex-none text-[0.8125rem] text-muted num">{shortDate(outfit.date)}</p>
      </div>
    </a>
  );
}

// רשת מוצרים: 2 בטלפון, עד 5 במסך רחב
export function Grid({ children, className = '' }) {
  return <div className={`grid grid-cols-2 gap-x-3 gap-y-8 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 lg:gap-x-5 ${className}`}>{children}</div>;
}
