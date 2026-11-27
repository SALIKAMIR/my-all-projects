import { motion } from 'framer-motion';
import type { ReactNode } from 'react';
import { pageMotion } from '../design-system/tokens';
import { cn } from '../utils/cn';

/** Consistent page enter transition with reduced-motion support handled by CSS. */
export function Page({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <motion.div {...pageMotion} className={cn('space-y-6', className)}>
      {children}
    </motion.div>
  );
}
