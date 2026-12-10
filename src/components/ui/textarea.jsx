import { forwardRef } from 'react';

const Textarea = forwardRef(function Textarea({
  className = '',
  autoComplete = 'off',
  autoCorrect = 'off',
  spellCheck = false,
  ...props
}, ref) {
  return (
    <textarea
      ref={ref}
      autoComplete={autoComplete}
      autoCorrect={autoCorrect}
      spellCheck={spellCheck}
      data-lpignore="true"
      className={`w-full rounded-sm border border-border bg-input px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground outline-none transition-colors focus:border-primary/60 focus:ring-2 focus:ring-primary/20 disabled:cursor-not-allowed disabled:opacity-50 resize-none ${className}`}
      {...props}
    />
  );
});

export { Textarea };
