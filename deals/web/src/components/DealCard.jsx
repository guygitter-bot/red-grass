// כרטיס דיל: תמונה, כותרת, תווית מחיר צהובה ואחוז ההנחה
import { imageUrl } from '../lib/api.js';
import { money, off } from '../lib/format.js';
import Icon from './Icon.jsx';

export function Price({ deal, big = false }) {
  const pct = off(deal);
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
      {deal.price > 0 && <span className={`price-tag font-display ${big ? 'text-3xl px-3 py-1' : 'text-lg px-2 py-0.5'} leading-tight`}>{money(deal.price)}</span>}
      {deal.was > 0 && <s className={`text-muted ${big ? 'text-base' : 'text-sm'}`}>{money(deal.was)}</s>}
      {pct > 0 && <span className={`font-extrabold text-deal ${big ? 'text-lg' : 'text-sm'}`}>‎-{pct}%</span>}
    </div>
  );
}

export default function DealCard({ deal, wide = false }) {
  return (
    <a href={`#/deal/${deal.id}`} className={`rise group flex flex-col overflow-hidden rounded-2xl bg-card ring-1 ring-line transition-shadow hover:shadow-[0_6px_20px_-8px_rgb(0_0_0/0.25)] ${wide ? 'w-44 shrink-0 lg:w-56' : ''}`}>
      <div className="relative aspect-square bg-stone">
        {deal.image ? (
          <img src={imageUrl(deal.image)} alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]" />
        ) : (
          <div className="grid h-full place-items-center text-muted"><Icon name="image" size={32} /></div>
        )}
        {deal.hot && (
          <span className="absolute top-2 start-2 inline-flex items-center gap-1 rounded-full bg-forest px-2 py-0.5 text-xs font-bold text-forest-ink">
            <Icon name="flame" size={13} /> חם
          </span>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-2 p-3">
        <h3 className="line-clamp-2 text-[0.95rem] font-semibold leading-snug">{deal.title}</h3>
        <div className="mt-auto"><Price deal={deal} /></div>
      </div>
    </a>
  );
}

export function DealGrid({ deals }) {
  return <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 lg:gap-4">{deals.map((d) => <DealCard key={d.id} deal={d} />)}</div>;
}

export function Empty({ title, children }) {
  return (
    <div className="rounded-2xl border border-dashed border-line px-6 py-12 text-center">
      <p className="font-display text-xl">{title}</p>
      {children && <p className="mt-2 text-muted">{children}</p>}
    </div>
  );
}
