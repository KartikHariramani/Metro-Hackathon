export const DESIGN_TOKENS = {
  colors: {
    primary: 'var(--color-primary)',
    primaryHover: 'var(--color-primary-hover)',
    navy: 'var(--color-navy)',
    secondary: 'var(--color-secondary)',
    background: 'var(--color-background)',
    surface: 'var(--color-surface)',
    accent: 'var(--color-accent)',
    border: 'var(--color-border)',
    textPrimary: 'var(--color-text-primary)',
    textSecondary: 'var(--color-text-secondary)',
    success: 'var(--color-success)',
    warning: 'var(--color-warning)',
    danger: 'var(--color-danger)',
  },
  shadows: {
    blueOffset: 'shadow-[4px_4px_0px_0px_#1D4ED8]',
    softBlueOffset: 'shadow-[4px_4px_0px_0px_rgba(29,78,216,0.18)]',
  },
  radius: {
    card: 'rounded-2xl',
    pill: 'rounded-full',
  },
} as const;
