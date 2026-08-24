import { forwardRef, type SelectHTMLAttributes } from "react";
import type { ReactNode } from "react";

interface FieldProps {
  label: string;
  hint?: string;
  children: ReactNode;
}

export function FieldWrap({ label, hint, children }: FieldProps) {
  return (
    <div className="field">
      <label>{label}</label>
      {children}
      {hint ? <span className="hint">{hint}</span> : null}
    </div>
  );
}

type SelectProps = SelectHTMLAttributes<HTMLSelectElement> & { label: string; hint?: string };

const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { label, hint, children, ...rest },
  ref,
) {
  return (
    <FieldWrap label={label} hint={hint}>
      <select ref={ref} className="select" {...rest}>
        {children}
      </select>
    </FieldWrap>
  );
});

export default Select;
