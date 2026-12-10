export function InputField({
  id,
  label,
  type = 'text',
  icon: Icon,
  error,
  helper,
  options,
  as = 'input',
  className = '',
  rightSlot,
  ...props
}) {
  const baseInputClasses = `w-full rounded-xl border bg-white py-2.5 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:outline-none focus:ring-2 focus:ring-sky-500/20 ${
    Icon ? 'pl-10' : 'pl-3.5'
  } ${rightSlot ? 'pr-10' : 'pr-3.5'} ${
    error
      ? 'border-rose-300 focus:border-rose-500'
      : 'border-slate-200 focus:border-sky-500'
  }`

  return (
    <div className={className}>
      {label && (
        <label htmlFor={id} className="mb-1.5 block text-xs font-semibold text-slate-700">
          {label}
        </label>
      )}
      <div className="relative">
        {Icon && (
          <Icon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        )}

        {as === 'select' ? (
          <select id={id} className={baseInputClasses} {...props}>
            {options?.map((opt) => (
              <option key={opt.value ?? opt} value={opt.value ?? opt}>
                {opt.label ?? opt}
              </option>
            ))}
          </select>
        ) : as === 'textarea' ? (
          <textarea
            id={id}
            className={`${baseInputClasses} min-h-24 py-2.5`}
            {...props}
          />
        ) : (
          <input id={id} type={type} className={baseInputClasses} {...props} />
        )}

        {rightSlot && (
          <div className="absolute right-2.5 top-1/2 -translate-y-1/2">{rightSlot}</div>
        )}
      </div>

      {error ? (
        <p className="mt-1 text-xs font-medium text-rose-600">{error}</p>
      ) : helper ? (
        <p className="mt-1 text-xs text-slate-500">{helper}</p>
      ) : null}
    </div>
  )
}
