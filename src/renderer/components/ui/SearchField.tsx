import type { ChangeEvent } from "react";
import { SearchIcon } from "./icons";

export default function SearchField({
  value,
  onChange,
  placeholder = "Search…",
  inputRef,
  testId,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  inputRef?: React.Ref<HTMLInputElement>;
  testId?: string;
}) {
  const handle = (e: ChangeEvent<HTMLInputElement>) => onChange(e.target.value);
  return (
    <div className="search-box">
      <SearchIcon />
      <input
        ref={inputRef}
        className="input"
        type="search"
        value={value}
        onChange={handle}
        placeholder={placeholder}
        aria-label={placeholder}
        data-testid={testId}
      />
    </div>
  );
}
