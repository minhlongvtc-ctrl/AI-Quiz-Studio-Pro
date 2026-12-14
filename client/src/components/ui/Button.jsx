import React from 'react';

const variants = {
  primary: 'bg-[#008080] text-white hover:bg-[#006666] disabled:bg-[#008080]/55',
  secondary: 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:bg-slate-100',
  accent: 'bg-[#EF8823] text-white hover:bg-orange-600 disabled:bg-[#EF8823]/55',
  success: 'bg-emerald-600 text-white hover:bg-emerald-700 disabled:bg-emerald-600/55',
  danger: 'bg-rose-600 text-white hover:bg-rose-700 disabled:bg-rose-600/55',
  ghost: 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 disabled:text-slate-400',
  subtle: 'bg-slate-100 text-slate-700 hover:bg-slate-200 disabled:bg-slate-100'
};

const sizes = {
  sm: 'min-h-9 px-3 text-xs',
  md: 'min-h-11 px-4 text-sm',
  lg: 'min-h-12 px-5 text-base'
};

function cx(...values) {
  return values.filter(Boolean).join(' ');
}

const Button = React.forwardRef(function Button(
  { children, className, variant = 'primary', size = 'md', loading = false, disabled, type = 'button', ...props },
  ref
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cx(
        'ui-motion inline-flex items-center justify-center gap-2 rounded-xl font-extrabold cursor-pointer disabled:cursor-not-allowed disabled:opacity-70',
        variants[variant] || variants.primary,
        sizes[size] || sizes.md,
        className
      )}
      {...props}
    >
      {loading && (
        <span
          aria-hidden="true"
          className="h-4 w-4 animate-spin rounded-full border-2 border-current border-r-transparent"
        />
      )}
      {children}
    </button>
  );
});

export default Button;
