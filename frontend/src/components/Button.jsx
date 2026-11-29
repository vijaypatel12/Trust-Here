const variants = {
  primary:
    'bg-navy-700 text-white hover:bg-navy-800 focus-visible:ring-navy-500',
  secondary:
    'bg-navy-100 text-navy-700 hover:bg-navy-200 focus-visible:ring-navy-300',
  accent:
    'gradient-accent text-white hover:opacity-90 focus-visible:ring-accent-400',
  outline:
    'border border-gray-300 bg-white text-gray-700 hover:bg-gray-50 focus-visible:ring-navy-300',
  ghost:
    'text-gray-600 hover:bg-gray-100 focus-visible:ring-gray-300',
  danger:
    'bg-danger-500 text-white hover:bg-danger-600 focus-visible:ring-danger-400',
};

const sizes = {
  sm: 'px-3 py-1.5 text-xs',
  md: 'px-4 py-2 text-sm',
  lg: 'px-6 py-2.5 text-base',
};

export default function Button({
  children,
  variant = 'primary',
  size = 'md',
  className = '',
  icon: Icon,
  iconRight: IconRight,
  disabled = false,
  ...props
}) {
  return (
    <button
      disabled={disabled}
      className={`
        inline-flex items-center justify-center gap-2 rounded-xl font-medium
        transition-all duration-200 ease-in-out
        focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2
        disabled:pointer-events-none disabled:opacity-50
        ${variants[variant]}
        ${sizes[size]}
        ${className}
      `}
      {...props}
    >
      {Icon && <Icon className="h-4 w-4" />}
      {children}
      {IconRight && <IconRight className="h-4 w-4" />}
    </button>
  );
}
