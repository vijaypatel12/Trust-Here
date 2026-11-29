export default function Card({
  children,
  className = '',
  padding = 'p-6',
  hover = false,
  gradient = false,
  ...props
}) {
  return (
    <div
      className={`
        rounded-2xl border border-gray-200 bg-white
        ${padding}
        ${hover ? 'shadow-card transition-shadow duration-200 hover:shadow-card-hover' : 'shadow-card'}
        ${gradient ? 'gradient-card border-0' : ''}
        ${className}
      `}
      {...props}
    >
      {children}
    </div>
  );
}

function CardHeader({ children, className = '' }) {
  return (
    <div className={`mb-4 flex items-center justify-between ${className}`}>
      {children}
    </div>
  );
}

function CardTitle({ children, className = '' }) {
  return (
    <h3 className={`text-lg font-semibold text-navy-900 ${className}`}>
      {children}
    </h3>
  );
}

function CardDescription({ children, className = '' }) {
  return (
    <p className={`text-sm text-gray-500 ${className}`}>
      {children}
    </p>
  );
}

Card.Header = CardHeader;
Card.Title = CardTitle;
Card.Description = CardDescription;
