import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactElement, ReactNode } from 'react';
import { Dialog } from '@base-ui/react/dialog';
import { Popover } from '@base-ui/react/popover';
import { Select } from '@base-ui/react/select';
import { Tooltip } from '@base-ui/react/tooltip';
import { Check, ChevronDown } from 'lucide-react';
import { cn } from '../../lib/cn';

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
type ButtonSize = 'xs' | 'sm' | 'md';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-[#1C1B18] text-white hover:bg-[#312F2A] shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_1px_2px_rgba(28,27,24,0.18)]',
  secondary:
    'bg-white text-[#1C1B18] border border-[#E5E3DD] hover:bg-[#F5F4F1] shadow-[0_1px_1px_rgba(28,27,24,0.03)]',
  ghost: 'bg-transparent text-[#57554F] hover:bg-[#EFECE6]/80 hover:text-[#1C1B18]',
  danger: 'bg-transparent text-[#9F2D24] hover:bg-[#FDF0EE]',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  xs: 'h-7 px-2.5 text-xs rounded-lg gap-1',
  sm: 'h-8 px-3 text-xs rounded-lg gap-1.5',
  md: 'h-9 px-4 text-[13px] rounded-xl gap-2',
};

export function Button({
  variant = 'secondary',
  size = 'sm',
  className,
  ...props
}: ButtonProps) {
  return (
    <button
      className={cn(
        'inline-flex items-center justify-center font-medium transition-all duration-150 active:scale-[0.98] disabled:opacity-45 disabled:active:scale-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1C1B18]',
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        className,
      )}
      {...props}
    />
  );
}

export function Input({
  className,
  ...props
}: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cn(
        'h-9 w-full rounded-xl border border-[#E5E3DD] bg-white px-3 text-[13px] text-[#1C1B18] placeholder:text-[#9A9891] transition focus:border-[#1C1B18]/40 focus:outline-none focus:ring-4 focus:ring-[#1C1B18]/[0.06]',
        className,
      )}
      {...props}
    />
  );
}

export function Tip({
  label,
  children,
}: {
  label: string;
  children: ReactElement;
}) {
  return (
    <Tooltip.Root>
      <Tooltip.Trigger render={children} />
      <Tooltip.Portal>
        <Tooltip.Positioner sideOffset={6} className="z-50">
          <Tooltip.Popup className="rounded-lg bg-[#1C1B18] px-2.5 py-1 text-[11px] font-medium text-white shadow-float transition-all duration-150 data-[starting-style]:scale-95 data-[starting-style]:opacity-0 data-[ending-style]:scale-95 data-[ending-style]:opacity-0">
            {label}
          </Tooltip.Popup>
        </Tooltip.Positioner>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}

export function ModalDialog({
  open,
  title,
  description,
  children,
}: {
  open: boolean;
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <Dialog.Root open={open}>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-50 bg-[#1C1B18]/30 backdrop-blur-md transition-opacity duration-200 data-[starting-style]:opacity-0 data-[ending-style]:opacity-0" />
        <Dialog.Popup className="fixed left-1/2 top-1/2 z-50 w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 -translate-y-1/2 rounded-2xl bg-white p-6 shadow-float transition-all duration-200 data-[starting-style]:scale-95 data-[starting-style]:opacity-0 data-[ending-style]:scale-95 data-[ending-style]:opacity-0">
          <Dialog.Title className="text-[17px] font-semibold tracking-[-0.02em] text-[#1C1B18]">
            {title}
          </Dialog.Title>
          {description && (
            <Dialog.Description className="mt-1 text-[13px] leading-relaxed text-[#6B6964]">
              {description}
            </Dialog.Description>
          )}
          <div className="mt-5">{children}</div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export function PopoverMenu({
  trigger,
  children,
  align = 'end',
  className,
}: {
  trigger: ReactElement;
  children: ReactNode;
  align?: 'start' | 'center' | 'end';
  className?: string;
}) {
  return (
    <Popover.Root>
      <Popover.Trigger render={trigger} />
      <Popover.Portal>
        <Popover.Positioner sideOffset={8} align={align} className="z-40">
          <Popover.Popup
            className={cn(
              'min-w-56 rounded-2xl bg-white p-2 shadow-float transition-all duration-150 origin-top data-[starting-style]:scale-95 data-[starting-style]:opacity-0 data-[ending-style]:scale-95 data-[ending-style]:opacity-0',
              className,
            )}
          >
            {children}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

export interface SelectOption<T extends string = string> {
  value: T;
  label: string;
  dotClass?: string;
}

export function SelectMenu<T extends string>({
  value,
  onValueChange,
  options,
  className,
  ariaLabel,
}: {
  value: T;
  onValueChange: (value: T) => void;
  options: SelectOption<T>[];
  className?: string;
  ariaLabel?: string;
}) {
  const selected = options.find((o) => o.value === value);

  return (
    <Select.Root
      value={value}
      onValueChange={(next) => {
        if (next != null) onValueChange(next as T);
      }}
    >
      <Select.Trigger
        aria-label={ariaLabel}
        className={cn(
          'inline-flex h-8 min-w-[6.75rem] items-center justify-between gap-2 rounded-lg border border-[#E5E3DD] bg-white px-2.5 text-xs font-medium text-[#1C1B18] shadow-[0_1px_1px_rgba(28,27,24,0.03)] transition hover:bg-[#F5F4F1] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1C1B18] data-[popup-open]:border-[#1C1B18]/40 data-[popup-open]:ring-4 data-[popup-open]:ring-[#1C1B18]/[0.06]',
          className,
        )}
      >
        <span className="inline-flex items-center gap-2 truncate">
          {selected?.dotClass && (
            <span className={cn('h-2 w-2 shrink-0 rounded-full', selected.dotClass)} />
          )}
          <Select.Value>{selected?.label ?? value}</Select.Value>
        </span>
        <Select.Icon className="text-[#9A9891]">
          <ChevronDown className="h-3.5 w-3.5" />
        </Select.Icon>
      </Select.Trigger>
      <Select.Portal>
        <Select.Positioner sideOffset={6} alignItemWithTrigger={false} className="z-50">
          <Select.Popup className="min-w-[8.5rem] origin-top rounded-xl border border-[#E9E7E2] bg-white p-1 shadow-float transition-all duration-150 data-[starting-style]:scale-95 data-[starting-style]:opacity-0 data-[ending-style]:scale-95 data-[ending-style]:opacity-0">
            <Select.List className="space-y-0.5 outline-none">
              {options.map((opt) => (
                <Select.Item
                  key={opt.value}
                  value={opt.value}
                  className="flex cursor-pointer select-none items-center justify-between gap-2.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-[#37352F] outline-none transition-colors data-[highlighted]:bg-[#F5F4F1] data-[highlighted]:text-[#1C1B18] data-[selected]:font-semibold data-[selected]:text-[#1C1B18]"
                >
                  <span className="inline-flex items-center gap-2">
                    {opt.dotClass && (
                      <span className={cn('h-2 w-2 shrink-0 rounded-full', opt.dotClass)} />
                    )}
                    <Select.ItemText>{opt.label}</Select.ItemText>
                  </span>
                  <Select.ItemIndicator className="text-[#1C1B18]">
                    <Check className="h-3.5 w-3.5" />
                  </Select.ItemIndicator>
                </Select.Item>
              ))}
            </Select.List>
          </Select.Popup>
        </Select.Positioner>
      </Select.Portal>
    </Select.Root>
  );
}

export { Tooltip as BaseTooltip };
