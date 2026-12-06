import type {
  ButtonHTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from 'react';

// Shared primitives. Pages compose these; colours come only from the tokens in app/globals.css.

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={`rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-5 shadow-[var(--color-shadow)] ${className}`}
    >
      {children}
    </div>
  );
}

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold tracking-tight text-[var(--color-text)]">{title}</h1>
        {description ? <p className="mt-1 text-sm text-[var(--color-text-2)]">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
    </div>
  );
}

const BUTTON_BASE =
  'inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-[var(--radius-md)] px-4 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50';

const BUTTON_VARIANT = {
  primary: 'bg-[var(--color-accent)] text-[var(--color-accent-contrast)] hover:bg-[var(--color-accent-hover)]',
  secondary:
    'border border-[var(--color-border-strong)] bg-[var(--color-surface)] text-[var(--color-text)] hover:bg-[var(--color-surface-2)]',
  ghost: 'text-[var(--color-text-2)] hover:bg-[var(--color-surface-2)] hover:text-[var(--color-text)]',
  danger: 'text-[var(--color-danger)] hover:bg-[var(--color-danger-soft)]',
} as const;

export function Button({
  variant = 'primary',
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof BUTTON_VARIANT }) {
  return <button className={`${BUTTON_BASE} ${BUTTON_VARIANT[variant]} ${className}`} {...props} />;
}

// Failed load or action: the message stays visible and the same action can be tried again.
// Callers: issue, project, board, members and projects pages. No other retry control exists.
export function LoadError({
  message,
  onRetry,
  className = '',
}: {
  message: string;
  onRetry: () => void;
  className?: string;
}) {
  return (
    <div className={`flex flex-wrap items-center gap-3 ${className}`}>
      <p role="alert" className="text-sm text-[var(--color-danger)]">
        {message}
      </p>
      <Button type="button" variant="secondary" className="h-8 px-3" onClick={onRetry}>
        Повторить
      </Button>
    </div>
  );
}

export function Field({
  label,
  error,
  children,
  className = '',
}: {
  label: string;
  error?: string | undefined;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={`flex flex-col gap-1.5 text-sm ${className}`}>
      <span className="font-medium text-[var(--color-text)]">{label}</span>
      {children}
      {error ? (
        <span role="alert" className="text-[var(--color-danger)]">
          {error}
        </span>
      ) : null}
    </label>
  );
}

const CONTROL =
  'w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 text-[var(--color-text)] placeholder:text-[var(--color-text-3)] disabled:opacity-50';

export function Input({ className = '', ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={`h-10 ${CONTROL} ${className}`} {...props} />;
}

export function Select({ className = '', ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select className={`h-10 ${CONTROL} ${className}`} {...props} />;
}

export function Textarea({ className = '', ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={`${CONTROL} py-2 ${className}`} {...props} />;
}

const TONE = {
  neutral: 'bg-[var(--color-surface-2)] text-[var(--color-text-2)]',
  accent: 'bg-[var(--color-accent-soft)] text-[var(--color-accent)]',
  warn: 'bg-[var(--color-warn-soft)] text-[var(--color-warn)]',
  ok: 'bg-[var(--color-ok-soft)] text-[var(--color-ok)]',
  danger: 'bg-[var(--color-danger-soft)] text-[var(--color-danger)]',
} as const;

export function Badge({
  tone = 'neutral',
  children,
  className = '',
}: {
  tone?: keyof typeof TONE;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${TONE[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

// Priority is shown as text plus a dot, so it does not rely on colour alone.
const PRIORITY: Record<string, { label: string; dot: string }> = {
  URGENT: { label: 'Срочный', dot: 'bg-[var(--color-danger)]' },
  HIGH: { label: 'Высокий', dot: 'bg-[var(--color-warn)]' },
  MEDIUM: { label: 'Средний', dot: 'bg-[var(--color-accent)]' },
  LOW: { label: 'Низкий', dot: 'bg-[var(--color-text-3)]' },
};

export function PriorityLabel({ priority }: { priority: string }) {
  const p = PRIORITY[priority] ?? { label: priority, dot: 'bg-[var(--color-text-3)]' };
  return (
    <span className="inline-flex items-center gap-1.5 text-sm text-[var(--color-text-2)]">
      <span aria-hidden className={`h-2 w-2 rounded-full ${p.dot}`} />
      {p.label}
    </span>
  );
}

export function Avatar({ name }: { name: string }) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
  return (
    <span
      aria-hidden
      className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--color-surface-2)] text-xs font-semibold text-[var(--color-text-2)] ring-1 ring-[var(--color-border)]"
    >
      {initials || '?'}
    </span>
  );
}

// Inline SVG icons (no emoji or text glyphs). All decorative: the labelled element carries the name.
type IconProps = { className?: string };
const svgProps = {
  xmlns: 'http://www.w3.org/2000/svg',
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
  focusable: false,
};

export function GripIcon({ className = 'h-4 w-4' }: IconProps) {
  return (
    <svg {...svgProps} className={className}>
      <circle cx="9" cy="6" r="1" />
      <circle cx="15" cy="6" r="1" />
      <circle cx="9" cy="12" r="1" />
      <circle cx="15" cy="12" r="1" />
      <circle cx="9" cy="18" r="1" />
      <circle cx="15" cy="18" r="1" />
    </svg>
  );
}

export function ArrowLeftIcon({ className = 'h-4 w-4' }: IconProps) {
  return (
    <svg {...svgProps} className={className}>
      <path d="M19 12H5M12 19l-7-7 7-7" />
    </svg>
  );
}

export function ChevronRightIcon({ className = 'h-4 w-4' }: IconProps) {
  return (
    <svg {...svgProps} className={className}>
      <path d="M9 6l6 6-6 6" />
    </svg>
  );
}

export function SearchIcon({ className = 'h-4 w-4' }: IconProps) {
  return (
    <svg {...svgProps} className={className}>
      <circle cx="11" cy="11" r="7" />
      <path d="M20 20l-3.5-3.5" />
    </svg>
  );
}

export function SortIcon({ direction, className = 'h-3.5 w-3.5' }: IconProps & { direction: 'asc' | 'desc' | null }) {
  return (
    <svg {...svgProps} className={className} style={{ opacity: direction ? 1 : 0.35 }}>
      <path d={direction === 'desc' ? 'M6 9l6 6 6-6' : 'M6 15l6-6 6 6'} />
    </svg>
  );
}
