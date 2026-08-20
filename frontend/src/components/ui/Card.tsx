import { cn } from '@/lib/utils';

interface CardProps {
  children: React.ReactNode;
  className?: string;
  hover?: boolean;
  style?: React.CSSProperties;
}

export function Card({ children, className, hover = false, style }: CardProps) {
  return (
    <div
      className={cn(
        'bg-[#1a1d27] border border-[#2a2d3a] rounded-xl p-6',
        hover && 'card-hover cursor-pointer',
        className
      )}
      style={style}
    >
      {children}
    </div>
  );
}

export function StatCard({
  title,
  value,
  icon: Icon,
  trend,
  trendUp,
}: {
  title: string;
  value: string | number;
  icon: React.ComponentType<{ className?: string }>;
  trend?: string;
  trendUp?: boolean;
}) {
  return (
    <Card>
      <div className="flex items-start justify-between">
        <div>
          <p className="text-sm text-gray-400 mb-1">{title}</p>
          <p className="text-2xl font-bold text-white">{value}</p>
          {trend && (
            <p className={cn('text-xs mt-1', trendUp ? 'text-red-400' : 'text-green-400')}>
              {trend}
            </p>
          )}
        </div>
        <div className="p-2.5 rounded-lg bg-indigo-600/10">
          <Icon className="w-5 h-5 text-indigo-400" />
        </div>
      </div>
    </Card>
  );
}

export function Badge({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <span className={cn('inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border', className)}>
      {children}
    </span>
  );
}
