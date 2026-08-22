const variants = {
  primary: 'bg-primary text-white hover:bg-primary-hover',
  danger: 'bg-danger text-white hover:opacity-90',
  ghost: 'bg-transparent text-gray-700 hover:bg-gray-100',
}

export default function Button({ variant = 'primary', className = '', ...props }) {
  return (
    <button
      className={`px-4 py-2 rounded-md text-sm font-medium transition disabled:opacity-50 disabled:cursor-not-allowed ${variants[variant]} ${className}`}
      {...props}
    />
  )
}
