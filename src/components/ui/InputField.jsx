import { useId } from 'react'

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
  const generatedId = useId()
  const resolvedId = id || generatedId
  const errorId = `${resolvedId}-error`
  const helperId = `${resolvedId}-helper`
  const describedBy = error ? errorId : helper ? helperId : undefined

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
        <label htmlFor={resolvedId} className="mb-1.5 block text-xs font-semibold text-slate-700">
          {label}
        </label>
      )}
      <div className="relative">
        {Icon && (
          <Icon
            aria-hidden="true"
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
          />
        )}

        {as === 'select' ? (
          <select
            id={resolvedId}
            aria-invalid={Boolean(error) || undefined}
            aria-describedby={describedBy}
            className={baseInputClasses}
            {...props}
          >
            {options?.map((opt) => (
              <option key={opt.value ?? opt} value={opt.value ?? opt}>
                {opt.label ?? opt}
              </option>
            ))}
          </select>
        ) : as === 'textarea' ? (
          <textarea
            id={resolvedId}
            aria-invalid={Boolean(error) || undefined}
            aria-describedby={describedBy}
            className={`${baseInputClasses} min-h-24 py-2.5`}
            {...props}
          />
        ) : (
          <input
            id={resolvedId}
            type={type}
            aria-invalid={Boolean(error) || undefined}
            aria-describedby={describedBy}
            className={baseInputClasses}
            {...props}
          />
        )}

        {rightSlot && (
          <div className="absolute right-2.5 top-1/2 -translate-y-1/2">{rightSlot}</div>
        )}
      </div>

      {error ? (
        <p id={errorId} role="alert" className="mt-1 text-xs font-medium text-rose-600">
          {error}
        </p>
      ) : helper ? (
        <p id={helperId} className="mt-1 text-xs text-slate-500">
          {helper}
        </p>
      ) : null}
    </div>
  )
}
