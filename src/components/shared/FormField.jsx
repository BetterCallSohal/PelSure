import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import DateField from '@/components/ui/DateField';
import { Sparkle, XCircle, WarningCircle } from '@phosphor-icons/react';

/**
 * Reusable FormField component for PelSure forms
 * @typedef {Object} FormFieldProps
 * @property {string} label - Field label (passed through i18n t())
 * @property {string} name - Field name
 * @property {"text" | "number" | "decimal" | "date" | "select" | "textarea" | "phone" | "email" | "toggle"} type - Input type
 * @property {string | number | boolean} value - Controlled input value
 * @property {function} onChange - Change handler: (e) => {} or (value) => {} for toggle
 * @property {function} [onBlur] - Blur handler for live field validation: (e) => {}
 * @property {Array<{value: string|number, label: string}>} [options] - Options for select type
 * @property {boolean} [required=false] - Field is required
 * @property {boolean} [readOnly=false] - Field is read-only
 * @property {string} [placeholder] - Input placeholder
 * @property {string} [error] - Error message (shows red below field)
 * @property {string} [hint] - Helper text (shows muted below field)
 * @property {string} [prefix] - Prefix inside input (e.g., "MYR", "%")
 * @property {string} [suffix] - Suffix inside input (e.g., "%")
 * @property {"stack" | "row"} [layout] - Toggle layout mode
 * @param {FormFieldProps} props
 */
export default function FormField({
  label,
  name,
  type = 'text',
  value,
  onChange,
  onBlur,
  options = [],
  required = false,
  readOnly = false,
  placeholder,
  error,
  hint,
  prefix,
  suffix,
  layout = 'stack',
  aiConfidence = null,
  autoDetectedBadge = null,
  duplicateWarning = null,
  autoComplete = "off",
  maxLength,
  min,
  max,
  step,
  inputMode,
  pattern,
  action = null,
  ...rest
}) {
  const prefixDigits = prefix ? String(prefix).replace(/\D/g, '') : '';
  const prefixedDecimal = type === 'decimal' && Boolean(prefix);
  const prefixedNumber = (type === 'decimal' || type === 'number') && Boolean(prefix);
  const cleanLabel = String(label || '').replace(/[*:]/g, '').replace(/\s+/g, ' ').trim();
  const defaultPlaceholder = placeholder || (() => {
    if (type === 'select') return `Select ${cleanLabel || 'an option'}`;
    if (type === 'date') return '';
    if (type === 'phone') return 'e.g. 0123456789';
    if (type === 'number' || type === 'decimal') return '';
    if (type === 'email') return 'e.g. name@example.com';
    if (type === 'textarea') return `e.g. ${cleanLabel || 'Enter details'}`;
    return `e.g. ${cleanLabel || 'Enter value'}`;
  })();

  const renderAILink = () => {
    if (!aiConfidence) return null;
    
    if (aiConfidence === 'EDITED') {
      return (
        <span title="Broker edited" className="ml-2 inline-flex items-center gap-1 text-[9px] leading-none uppercase font-bold px-1.5 py-0.5 rounded border bg-muted/50 text-muted-foreground border-border/50">
          EDITED
        </span>
      );
    }
    
    const isHigh = aiConfidence.toUpperCase() === 'HIGH';
    const isMed = aiConfidence.toUpperCase() === 'MEDIUM';
    const isLow = aiConfidence.toUpperCase() === 'LOW';
    
    const color = isHigh ? 'bg-green-500/15 text-green-500 border-green-500/30' :
                  isMed ? 'bg-amber-500/15 text-amber-500 border-amber-500/30' : 'bg-red-500/15 text-red-500 border-red-500/30';
                  
    const text = isHigh ? 'AI' : isMed ? 'AI MED' : 'AI LOW';
    const tooltipText = isHigh ? 'AI extracted • High confidence' : isMed ? 'AI extracted • Medium confidence' : 'AI extracted • Low confidence';
    
    return (
      <span title={tooltipText} className={`ml-2 inline-flex items-center gap-1 text-[9px] leading-none uppercase font-bold px-1.5 py-0.5 rounded border ${color}`}>
        <Sparkle size={10} weight="fill" />
        {text}
      </span>
    );
  };

  const renderLabel = () => (
    <div className="flex items-center justify-between mb-1 w-full gap-2">
      <label htmlFor={name} className="text-sm font-medium text-foreground flex items-center">
        {label}
        {required && <span className="ml-1 text-destructive font-bold">*</span>}
        {renderAILink()}
      </label>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );

  const renderFieldFooter = () => (
    <>
      {error && <span className="text-xs text-destructive mt-1 flex items-center gap-1 font-medium"><XCircle size={13} className="shrink-0" /> {error}</span>}
      {duplicateWarning && (
        <span className="text-xs text-amber-500 mt-1 flex items-center gap-1 font-medium bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/20">
          <WarningCircle size={13} className="shrink-0" /> {duplicateWarning}
        </span>
      )}
      {autoDetectedBadge && (
        <span className="text-xs text-emerald-500 mt-1 flex items-center gap-1 font-medium bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20">
          <Sparkle size={12} weight="fill" className="shrink-0" />
          {autoDetectedBadge}
        </span>
      )}
      {hint && !error && !duplicateWarning && !autoDetectedBadge && (
        <span className="text-xs text-muted-foreground mt-1">{hint}</span>
      )}
    </>
  );

  // Render select type
  if (type === 'select') {
    return (
      <div data-field={name} className="flex flex-col gap-1 w-full">
        {renderLabel()}
        <Select 
          value={String(value ?? "")} 
          onValueChange={(newValue) => {
            onChange({ target: { name, value: newValue } });
            if (onBlur) onBlur({ target: { name, value: newValue } });
          }}
        >
          <SelectTrigger
            id={name}
            disabled={readOnly}
            onBlur={onBlur}
            className={`h-10 flex items-center justify-between ${error ? 'border-destructive' : ''}`}
          >
            <SelectValue placeholder={defaultPlaceholder} />
          </SelectTrigger>
          <SelectContent>
            {(Array.isArray(options) ? options : [])
              .filter(Boolean)
              .map((opt, idx) => {
                const optVal = typeof opt === "object" && opt !== null ? (opt.value ?? opt.id ?? idx) : opt;
                const optLabel = typeof opt === "object" && opt !== null ? (opt.label ?? opt.name ?? String(optVal)) : String(opt);
                return (
                  <SelectItem key={`${optVal}-${idx}`} value={String(optVal)}>
                    {optLabel}
                  </SelectItem>
                );
              })}
          </SelectContent>
        </Select>
        {renderFieldFooter()}
      </div>
    );
  }

  // Render textarea type
  if (type === 'textarea') {
    return (
      <div data-field={name} className="flex flex-col gap-1 w-full">
        {renderLabel()}
        <Textarea
          id={name}
          name={name}
          autoComplete={autoComplete}
          autoCorrect="off"
          spellCheck={false}
          data-lpignore="true"
          maxLength={maxLength}
          value={value ?? ''}
          onChange={onChange}
          onBlur={onBlur}
          placeholder={defaultPlaceholder}
          readOnly={readOnly}
          className={`w-full h-10 max-h-10 bg-card border border-border rounded-md px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary placeholder:text-muted-foreground resize-none overflow-hidden ${error ? 'border-destructive' : ''}`}
          required={required}
        />
        {renderFieldFooter()}
      </div>
    );
  }

  // Render toggle type (Switch)
  if (type === 'toggle') {
    if (layout === 'row') {
      return (
        <div data-field={name} className="flex items-center justify-between gap-3 rounded-sm border border-border bg-card px-3 py-2">
          <div className="flex min-w-0 flex-col gap-0.5">
            <label htmlFor={name} className="text-sm font-medium text-foreground cursor-pointer flex items-center">
              {label}
              {required && <span className="ml-1 text-destructive">*</span>}
              {renderAILink()}
            </label>
            {renderFieldFooter()}
          </div>
          <Switch
            id={name}
            checked={Boolean(value)}
            onCheckedChange={(checked) => onChange({ target: { name, value: checked } })}
            disabled={readOnly}
          />
        </div>
      );
    }

    return (
      <div data-field={name} className="flex flex-col gap-1 w-full">
        <div className="flex items-center gap-3">
          <Switch
            id={name}
            checked={Boolean(value)}
            onCheckedChange={(checked) => onChange({ target: { name, value: checked } })}
            disabled={readOnly}
          />
          <label htmlFor={name} className="text-sm font-medium text-foreground cursor-pointer flex items-center">
            {label}
            {required && <span className="ml-1 text-destructive">*</span>}
            {renderAILink()}
          </label>
        </div>
        {renderFieldFooter()}
      </div>
    );
  }

  // Render date type with custom DateField
  if (type === 'date') {
    return (
      <div data-field={name} className="flex flex-col gap-1 w-full">
        {renderLabel()}
        <DateField 
          value={value} 
          min={min}
          max={max}
          onChange={(newValue) => {
            onChange({ target: { name, value: newValue } });
          }} 
          onBlur={(e) => {
            if (onBlur) onBlur({ target: { name, value: e?.target?.value ?? value } });
          }}
          placeholder={defaultPlaceholder}
          invalid={Boolean(error)}
          disabled={readOnly}
        />
        {renderFieldFooter()}
      </div>
    );
  }

  if (type === 'phone') {
    const rawValue = String(value ?? '');
    const displayValue = prefixDigits
      ? rawValue.replace(new RegExp(`^[+]?${prefixDigits}`), '')
      : rawValue;

    return (
      <div data-field={name} className="flex flex-col gap-1 w-full">
        {renderLabel()}
        <div className="flex items-center border border-border rounded-md overflow-hidden h-10">
          {prefix && (
            <span className="px-3 h-full flex items-center justify-center text-sm font-medium text-muted-foreground border-r border-border bg-muted select-none">{prefix}</span>
          )}
          <input
            id={name}
            name={name}
            type="tel"
            autoComplete={autoComplete}
            autoCorrect="off"
            spellCheck={false}
            data-lpignore="true"
            maxLength={maxLength}
            value={displayValue ?? ""}
            onChange={(e) => {
              let digits = e.target.value.replace(/\D/g, '');
              if (maxLength && digits.length > maxLength) {
                digits = digits.slice(0, maxLength);
              }
              onChange({ target: { name, value: digits ? `${prefix || ''}${digits}` : (required ? `${prefix || ''}` : '') } });
            }}
            onBlur={onBlur}
            placeholder={defaultPlaceholder}
            readOnly={readOnly}
            required={required}
            className={`flex-1 bg-transparent px-3 py-2 text-sm outline-none text-left ${error ? 'border-destructive' : ''} ${suffix ? 'pr-10' : ''}`}
            style={{ textAlign: 'left', direction: 'ltr' }}
          />
          {suffix && (
            <span className="absolute right-3 text-sm text-muted-foreground pointer-events-none">{suffix}</span>
          )}
        </div>
        {renderFieldFooter()}
      </div>
    );
  }

  // Render text, number, decimal, email types
  return (
    <div data-field={name} className="flex flex-col gap-1 w-full">
      {renderLabel()}
      {prefix ? (
        <div className="flex items-center border border-border rounded-md overflow-hidden">
          <span className="px-3 py-2 text-sm text-muted-foreground border-r border-border bg-muted whitespace-nowrap select-none">{prefix}</span>
          <input
            id={name}
            name={name}
            type={type === 'decimal' ? 'number' : type === 'phone' ? 'tel' : type}
            autoComplete={autoComplete}
            autoCorrect="off"
            spellCheck={false}
            data-lpignore="true"
            maxLength={maxLength}
            min={min}
            max={max}
            inputMode={inputMode || (type === 'decimal' ? 'decimal' : type === 'number' ? 'numeric' : undefined)}
            pattern={pattern}
            value={value ?? ''}
            onChange={onChange}
            onBlur={onBlur}
            placeholder={defaultPlaceholder}
            readOnly={readOnly}
            required={required}
            step={step || (type === 'decimal' ? '0.01' : undefined)}
            className={`flex-1 bg-transparent px-3 py-2 text-sm outline-none text-left ${prefixedNumber ? '[appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none' : ''} ${error ? 'border-destructive' : ''}`}
            style={{ textAlign: 'left', direction: 'ltr' }}
          />
        </div>
      ) : (
        <div className="relative flex items-center h-10">
          <Input
            id={name}
            name={name}
            type={type === 'decimal' ? 'number' : type === 'phone' ? 'tel' : type}
            autoComplete={autoComplete}
            autoCorrect="off"
            spellCheck={false}
            data-lpignore="true"
            maxLength={maxLength}
            min={min}
            max={max}
            inputMode={inputMode || (type === 'decimal' ? 'decimal' : type === 'number' ? 'numeric' : undefined)}
            pattern={pattern}
            value={value ?? ''}
            onChange={onChange}
            onBlur={onBlur}
            placeholder={defaultPlaceholder}
            readOnly={readOnly}
            required={required}
            step={step || (type === 'decimal' ? '0.01' : undefined)}
            className={`w-full h-10 bg-card border border-border rounded-md px-3 ${prefixedDecimal ? 'py-0 leading-10 text-left' : 'py-2'} text-left text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary placeholder:text-muted-foreground ${prefixedNumber ? '[appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none' : ''} ${suffix ? 'pr-10' : ''} ${error ? 'border-destructive' : ''}`}
          />
          {suffix && (
            <span className="absolute right-3 text-sm text-muted-foreground pointer-events-none">{suffix}</span>
          )}
        </div>
      )}
      {renderFieldFooter()}
    </div>
  );
}
