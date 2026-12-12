import React from 'react';

interface SwitchTrackProps {
  checked: boolean;
  size?: 'sm' | 'md';
  color?: 'sky' | 'emerald' | 'amber';
  className?: string;
}

const colorClasses: Record<NonNullable<SwitchTrackProps['color']>, string> = {
  sky: 'bg-sky-500',
  emerald: 'bg-emerald-500',
  amber: 'bg-amber-500',
};

export const SwitchTrack: React.FC<SwitchTrackProps> = ({ checked, size = 'md', color = 'sky', className = '' }) => {
  const isSmall = size === 'sm';
  return (
    <span
      aria-hidden="true"
      className={`${isSmall ? 'w-10 h-5 p-0.5' : 'w-12 h-6 p-0.5'} flex items-center rounded-full transition-colors duration-200 shrink-0 ${
        checked ? colorClasses[color] : 'bg-slate-300 dark:bg-slate-700'
      } ${className}`}
    >
      <span
        className={`bg-white rounded-full shadow transform transition-transform duration-200 ${
          isSmall ? 'w-4 h-4' : 'w-5 h-5'
        } ${checked ? (isSmall ? 'translate-x-5' : 'translate-x-6') : 'translate-x-0'}`}
      />
    </span>
  );
};

interface SwitchButtonProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: React.ReactNode;
  description?: React.ReactNode;
  disabled?: boolean;
  className?: string;
  color?: SwitchTrackProps['color'];
}

export const SwitchButton: React.FC<SwitchButtonProps> = ({
  checked,
  onChange,
  label,
  description,
  disabled = false,
  className = '',
  color = 'sky',
}) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    disabled={disabled}
    onClick={() => onChange(!checked)}
    className={`w-full flex items-center justify-between gap-4 rounded-xl border px-3.5 py-3 text-left transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
      checked
        ? 'border-sky-300 bg-sky-50/70 dark:border-sky-500/40 dark:bg-sky-950/20'
        : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950/40'
    } ${className}`}
  >
    <span className="min-w-0">
      <span className="block text-xs sm:text-sm font-semibold text-slate-900 dark:text-white">{label}</span>
      {description && (
        <span className="block text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">{description}</span>
      )}
    </span>
    <SwitchTrack checked={checked} color={color} />
  </button>
);
