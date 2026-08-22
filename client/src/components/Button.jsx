import { cn } from '../lib/cn'

const variants = {
  primary: 'bg-primary text-cream hover:bg-primary-hover',
  danger: 'bg-danger text-cream hover:opacity-90',
  ghost: 'bg-transparent text-ink border border-border hover:bg-cream-deep',
}

export default function Button({ variant = 'primary', className = '', ...props }) {
  return (
    <button
      className={cn(
        'px-4 py-2 rounded-full text-sm font-semibold transition disabled:opacity-50 disabled:cursor-not-allowed',
        variants[variant],
        className
      )}
      {...props}
    />
  )
}
