import {
  Button as HeroButton,
  type ButtonProps as HeroButtonProps,
} from '@heroui/react';
import type { ReactNode } from 'react';

export type ButtonVariant =
  | 'primary'
  | 'secondary'
  | 'tertiary'
  | 'danger'
  | 'ghost'
  | 'outline';

export type ButtonProps = Omit<HeroButtonProps, 'variant' | 'children'> & {
  variant?: ButtonVariant;
  children?: ReactNode;
  /** Maps success CTA onto primary + success class until HeroUI adds a success variant. */
  tone?: 'default' | 'success';
};

/**
 * Thin HeroUI Button wrapper with stable semantic variants for admin pages.
 */
export function Button({
  variant = 'primary',
  tone = 'default',
  className,
  children,
  ...rest
}: ButtonProps) {
  const heroVariant =
    variant === 'outline' ? 'secondary' : (variant as HeroButtonProps['variant']);

  return (
    <HeroButton
      variant={heroVariant}
      className={[
        tone === 'success' ? 'ui-btn-success' : null,
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      {...rest}
    >
      {children}
    </HeroButton>
  );
}
