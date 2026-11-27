import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { Link, type LinkProps } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { cn } from '../utils/cn';

type Variant = 'primary' | 'secondary' | 'ghost' | 'subtle' | 'danger';
type Size = 'sm' | 'md' | 'lg' | 'icon';

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  icon?: ReactNode;
  iconRight?: ReactNode;
};

const variants: Record<Variant, string> = {
  primary:
    'bg-ink text-[#f7f5f1] border border-ink hover:bg-[#2b2925] hover:border-[#2b2925] active:bg-ink shadow-card',
  secondary:
    'bg-elevated text-ink border border-line-strong hover:border-ink hover:bg-[#faf8f5] active:bg-subtle shadow-card',
  ghost: 'bg-transparent text-muted border border-transparent hover:bg-subtle hover:text-ink',
  subtle: 'bg-subtle text-ink border border-transparent hover:bg-[#e7e2d9]',
  danger: 'bg-[#9c4f43] text-white border border-[#9c4f43] hover:bg-[#8a4439] active:bg-[#7b3c32]',
};

const sizes: Record<Size, string> = {
  sm: 'h-8 px-3 text-[12.5px] rounded-lg gap-1.5',
  md: 'h-9.5 px-4 text-[13px] rounded-[10px] gap-2',
  lg: 'h-11 px-5 text-[13.5px] rounded-[11px] gap-2',
  icon: 'h-9 w-9 rounded-[10px] justify-center',
};

export const buttonBase =
  'inline-flex select-none items-center justify-center whitespace-nowrap font-medium transition-all duration-200 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink';

export const buttonVariants = variants;
export const buttonSizes = sizes;

export function ButtonLink({
  className,
  variant = 'secondary',
  size = 'md',
  icon,
  iconRight,
  children,
  ...props
}: LinkProps & { variant?: Variant; size?: Size; icon?: ReactNode; iconRight?: ReactNode }) {
  return (
    <Link className={cn(buttonBase, variants[variant], sizes[size], className)} {...props}>
      {icon}
      {children}
      {iconRight}
    </Link>
  );
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { className, variant = 'secondary', size = 'md', loading, icon, iconRight, children, disabled, type = 'button', ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      className={cn(buttonBase, variants[variant], sizes[size], className)}
      {...props}
    >
      {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : icon}
      {children}
      {iconRight}
    </button>
  );
});
