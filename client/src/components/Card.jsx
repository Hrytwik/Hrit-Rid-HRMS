import { cn } from '../lib/cn'

export default function Card({ className = '', children, ...props }) {
  return (
    <div
      className={cn('bg-surface rounded-2xl border border-border p-6', className)}
      {...props}
    >
      {children}
    </div>
  )
}
