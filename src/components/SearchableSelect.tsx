import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Search, X } from 'lucide-react';

export interface SearchableSelectOption {
  value: string;
  label: string;
  sublabel?: string;
  keywords?: string;
}

interface SearchableSelectProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  options: SearchableSelectOption[];
  placeholder?: string;
  searchPlaceholder?: string;
  emptyOptionLabel?: string;
  emptyOptionSublabel?: string;
  allowClear?: boolean;
  clearValue?: string;
  allowCustomValue?: boolean;
  disabled?: boolean;
  minSearchChars?: number;
  compact?: boolean;
  showSelectedSublabel?: boolean;
  className?: string;
  'aria-label'?: string;
}

export function SearchableSelect({
  id,
  value,
  onChange,
  options,
  placeholder = '-- Pilih Data --',
  searchPlaceholder = 'Ketik minimal 3 huruf untuk mencari...',
  emptyOptionLabel,
  emptyOptionSublabel,
  allowClear = true,
  clearValue = '',
  allowCustomValue = false,
  disabled = false,
  minSearchChars = 3,
  compact = false,
  showSelectedSublabel = true,
  className = '',
  'aria-label': ariaLabel,
}: SearchableSelectProps) {
  const autoId = useId();
  const inputId = id || autoId;
  const listboxId = `${inputId}-listbox`;

  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [hasTyped, setHasTyped] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState<number>(-1);

  const selectedOption = useMemo(
    () => options.find((opt) => opt.value === value),
    [options, value]
  );

  // Sync internal text for allowCustomValue when closed or value changes externally
  useEffect(() => {
    if (allowCustomValue && !isOpen) {
      setSearchQuery(value);
      setHasTyped(false);
    }
  }, [allowCustomValue, isOpen, value]);

  // Close dropdown on click outside
  useEffect(() => {
    const handlePointerDown = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
        setHighlightedIndex(-1);
        if (!allowCustomValue) {
          setSearchQuery('');
          setHasTyped(false);
        } else {
          setHasTyped(false);
        }
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, [allowCustomValue]);

  const activeQuery = allowCustomValue
    ? hasTyped
      ? searchQuery
      : ''
    : searchQuery;

  const trimmedQuery = activeQuery.trim().toLowerCase();
  const isFiltering = trimmedQuery.length >= minSearchChars;

  const filteredOptions = useMemo(() => {
    if (!isFiltering) return options;
    return options.filter((opt) => {
      const haystack = `${opt.label} ${opt.sublabel ?? ''} ${opt.keywords ?? ''}`.toLowerCase();
      return haystack.includes(trimmedQuery);
    });
  }, [options, isFiltering, trimmedQuery]);

  // Combined selectable entries for keyboard navigation (empty option + filtered options)
  const navItems = useMemo(() => {
    const items: { value: string; label: string; sublabel?: string; isEmpty?: boolean }[] = [];
    if (emptyOptionLabel !== undefined && !isFiltering) {
      items.push({
        value: clearValue,
        label: emptyOptionLabel,
        sublabel: emptyOptionSublabel,
        isEmpty: true,
      });
    } else if (emptyOptionLabel !== undefined && isFiltering) {
      const emptyHaystack = `${emptyOptionLabel} ${emptyOptionSublabel ?? ''}`.toLowerCase();
      if (emptyHaystack.includes(trimmedQuery)) {
        items.push({
          value: clearValue,
          label: emptyOptionLabel,
          sublabel: emptyOptionSublabel,
          isEmpty: true,
        });
      }
    }
    for (const opt of filteredOptions) {
      items.push(opt);
    }
    return items;
  }, [emptyOptionLabel, emptyOptionSublabel, clearValue, filteredOptions, isFiltering, trimmedQuery]);

  const openDropdown = () => {
    if (disabled) return;
    setIsOpen(true);
    setHighlightedIndex(-1);
    if (allowCustomValue) {
      setSearchQuery(value);
      setHasTyped(false);
    } else {
      setSearchQuery('');
      setHasTyped(false);
    }
  };

  const handleSelectOption = (nextVal: string) => {
    onChange(nextVal);
    setIsOpen(false);
    setHighlightedIndex(-1);
    setHasTyped(false);
    setSearchQuery(allowCustomValue ? nextVal : '');
  };

  const handleClear = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (disabled) return;
    if (allowCustomValue) {
      onChange('');
      setSearchQuery('');
      setHasTyped(false);
      setIsOpen(true);
      inputRef.current?.focus();
      return;
    }

    if (searchQuery !== '') {
      setSearchQuery('');
      setHasTyped(false);
      setIsOpen(true);
      inputRef.current?.focus();
      return;
    }

    const canResetToClear =
      emptyOptionLabel !== undefined ||
      clearValue !== '' ||
      allowClear;

    if (canResetToClear && value !== clearValue && (emptyOptionLabel !== undefined || allowClear)) {
      onChange(clearValue);
    }
    setSearchQuery('');
    setHasTyped(false);
    setIsOpen(true);
    inputRef.current?.focus();
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const nextText = e.target.value;
    setSearchQuery(nextText);
    setHasTyped(true);
    setHighlightedIndex(-1);
    if (!isOpen) setIsOpen(true);
    if (allowCustomValue) {
      onChange(nextText);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (disabled) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!isOpen) {
        openDropdown();
        return;
      }
      setHighlightedIndex((prev) =>
        navItems.length === 0 ? -1 : prev < navItems.length - 1 ? prev + 1 : 0
      );
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!isOpen) {
        openDropdown();
        return;
      }
      setHighlightedIndex((prev) =>
        navItems.length === 0 ? -1 : prev > 0 ? prev - 1 : navItems.length - 1
      );
    } else if (e.key === 'Enter') {
      if (isOpen && highlightedIndex >= 0 && navItems[highlightedIndex]) {
        e.preventDefault();
        handleSelectOption(navItems[highlightedIndex].value);
      } else if (isOpen && isFiltering && filteredOptions.length === 1 && !allowCustomValue) {
        e.preventDefault();
        handleSelectOption(filteredOptions[0].value);
      } else if (isOpen && allowCustomValue) {
        setIsOpen(false);
      }
    } else if (e.key === 'Escape') {
      if (isOpen) {
        e.preventDefault();
        setIsOpen(false);
        setHighlightedIndex(-1);
        setHasTyped(false);
        if (!allowCustomValue) {
          setSearchQuery('');
        }
      }
    }
  };

  const displayLabel = selectedOption
    ? selectedOption.label
    : allowCustomValue
      ? value
      : '';

  const showClearButton =
    !disabled &&
    (searchQuery.length > 0 || (value !== '' && value !== clearValue));

  const heightClass = compact ? 'min-h-[44px]' : 'min-h-[46px]';

  const inputDisplayValue = allowCustomValue
    ? isOpen
      ? searchQuery
      : value
    : isOpen
      ? searchQuery
      : displayLabel;

  const inputPlaceholder = allowCustomValue
    ? placeholder
    : isOpen
      ? selectedOption
        ? `Cari (${selectedOption.label})... ketik min. ${minSearchChars} huruf`
        : searchPlaceholder
      : emptyOptionLabel || placeholder;

  const hasSelectedNonEmpty = Boolean(selectedOption && value !== clearValue && value !== '');

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <div
        className={`flex items-center w-full ${heightClass} rounded-lg border transition-colors ${
          disabled
            ? 'bg-slate-100 border-slate-300 text-slate-600 cursor-not-allowed'
            : isOpen
              ? 'bg-white border-[#0284C7] ring-2 ring-[#0284C7]'
              : 'bg-white border-slate-300 hover:border-slate-400'
        }`}
      >
        {isOpen && !disabled && (
          <Search className="w-4 h-4 text-[#0284C7] ml-3 shrink-0 pointer-events-none" />
        )}

        <input
          ref={inputRef}
          id={inputId}
          type="text"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={isOpen}
          aria-controls={listboxId}
          aria-label={ariaLabel}
          disabled={disabled}
          value={inputDisplayValue}
          placeholder={inputPlaceholder}
          onFocus={() => {
            if (!isOpen) openDropdown();
          }}
          onClick={() => {
            if (!isOpen) openDropdown();
          }}
          onChange={handleInputChange}
          onKeyDown={handleKeyDown}
          className={`w-full bg-transparent ${
            isOpen && !disabled ? 'pl-2' : 'pl-3.5'
          } pr-2 py-2 text-base focus:outline-none truncate ${
            disabled
              ? 'text-slate-600 cursor-not-allowed'
              : hasSelectedNonEmpty && !isOpen
                ? 'font-medium text-[#0F172A]'
                : 'text-[#0F172A]'
          } ${
            isOpen && selectedOption && !allowCustomValue
              ? 'placeholder:text-slate-600 placeholder:font-medium'
              : 'placeholder:text-slate-500'
          }`}
        />

        <div className="flex items-center gap-0.5 pr-2 shrink-0">
          {showClearButton && (
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={handleClear}
              title={
                allowCustomValue || value !== clearValue
                  ? 'Kosongkan / ganti pilihan'
                  : 'Bersihkan pencarian'
              }
              aria-label="Kosongkan atau ganti pilihan"
              className="p-1.5 rounded-md text-slate-500 hover:text-rose-700 hover:bg-rose-50 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}

          <button
            type="button"
            tabIndex={-1}
            disabled={disabled}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              if (disabled) return;
              if (isOpen) {
                setIsOpen(false);
                setHasTyped(false);
                if (!allowCustomValue) setSearchQuery('');
              } else {
                openDropdown();
                inputRef.current?.focus();
              }
            }}
            aria-label="Buka atau tutup daftar pilihan"
            className="p-1.5 rounded-md text-slate-500 hover:text-[#0F172A] hover:bg-slate-100 transition-colors cursor-pointer disabled:cursor-not-allowed"
          >
            <ChevronDown
              className={`w-4 h-4 transition-transform ${isOpen ? 'rotate-180 text-[#0284C7]' : ''}`}
            />
          </button>
        </div>
      </div>

      {/* Selected sublabel hint below closed input when helpful */}
      {showSelectedSublabel && selectedOption?.sublabel && !isOpen && (
        <div className="text-xs font-mono-tabular text-slate-600 mt-1 truncate">
          {selectedOption.sublabel}
        </div>
      )}

      {isOpen && !disabled && (
        <div
          id={listboxId}
          role="listbox"
          className="absolute left-0 right-0 z-50 mt-1.5 bg-white border border-slate-300 rounded-xl shadow-xl overflow-hidden"
        >
          {/* Hint header */}
          <div className="px-3 py-2 bg-[#F8FAFC] border-b border-slate-200 flex items-center justify-between gap-2 text-xs text-slate-600">
            {isFiltering ? (
              <span>
                Menampilkan <strong className="text-[#0284C7]">{filteredOptions.length}</strong> hasil cocok untuk &ldquo;{activeQuery.trim()}&rdquo;
              </span>
            ) : trimmedQuery.length > 0 ? (
              <span>
                Ketik minimal {minSearchChars} huruf untuk menyaring ({trimmedQuery.length}/{minSearchChars}) — menampilkan semua daftar
              </span>
            ) : (
              <span>
                Menampilkan semua {options.length} pilihan · ketik min. {minSearchChars} huruf untuk mencari
              </span>
            )}

            {searchQuery.length > 0 && (
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  setSearchQuery('');
                  setHasTyped(false);
                  inputRef.current?.focus();
                }}
                className="font-bold text-[#0284C7] hover:underline shrink-0 cursor-pointer"
              >
                Reset cari
              </button>
            )}
          </div>

          <div className="max-h-64 overflow-y-auto divide-y divide-slate-100">
            {navItems.length === 0 ? (
              <div className="px-4 py-4 text-center space-y-2">
                <div className="text-sm font-semibold text-slate-700">
                  Tidak ada pilihan yang cocok dengan &ldquo;{activeQuery.trim()}&rdquo;.
                </div>
                {allowCustomValue && activeQuery.trim() !== '' ? (
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => handleSelectOption(activeQuery.trim())}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs font-bold cursor-pointer"
                  >
                    Gunakan &ldquo;{activeQuery.trim()}&rdquo;
                  </button>
                ) : (
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      setSearchQuery('');
                      setHasTyped(false);
                      inputRef.current?.focus();
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-[#0F172A] text-xs font-bold cursor-pointer"
                  >
                    Tampilkan Semua Pilihan
                  </button>
                )}
              </div>
            ) : (
              navItems.map((item, idx) => {
                const isSelected = item.value === value;
                const isHighlighted = idx === highlightedIndex;
                return (
                  <button
                    key={`${item.isEmpty ? '__empty__' : item.value}-${idx}`}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onMouseDown={(e) => e.preventDefault()}
                    onMouseEnter={() => setHighlightedIndex(idx)}
                    onClick={() => handleSelectOption(item.value)}
                    className={`w-full px-3.5 py-2.5 text-left flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-sky-50 text-[#0369A1]'
                        : isHighlighted
                          ? 'bg-slate-100 text-[#0F172A]'
                          : 'bg-white text-[#0F172A] hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div
                        className={`text-sm sm:text-base leading-snug truncate ${
                          item.isEmpty
                            ? 'italic text-slate-600 font-medium'
                            : isSelected
                              ? 'font-bold text-[#0369A1]'
                              : 'font-semibold text-[#0F172A]'
                        }`}
                      >
                        {item.label}
                      </div>
                      {item.sublabel && (
                        <div className="text-xs font-mono-tabular text-slate-600 truncate mt-0.5">
                          {item.sublabel}
                        </div>
                      )}
                    </div>
                    {isSelected && (
                      <Check className="w-4 h-4 text-[#0284C7] shrink-0" />
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
