import React from 'react';
import Navbar from '../Navbar';

export default function AppShell({ children, className = '' }) {
  return (
    <div className={`min-h-screen bg-[var(--color-canvas)] text-[var(--color-ink)] ${className}`}>
      <Navbar />
      {children}
    </div>
  );
}
