'use client';

import { motion } from 'motion/react';
import type { ReactNode } from 'react';

import { cn } from '@/lib/utils';

import './shell.css';

/** Whatever stands in front of the backdrop. Pages slide, pictures fade into each other. */
export function Picture({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <motion.div className={cn('classic-picture', className)} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.22, ease: 'linear' } }} transition={{ duration: 0.3, ease: 'linear' }}>
      {children}
    </motion.div>
  );
}
