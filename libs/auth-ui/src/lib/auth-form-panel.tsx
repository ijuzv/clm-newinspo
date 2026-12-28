import type { ReactNode } from 'react';

interface AuthFormPanelProps {
  title: string;
  description?: string;
  children: ReactNode;
}

export function AuthFormPanel({
  title,
  description,
  children,
}: AuthFormPanelProps) {
  return (
    <section className="clm-auth-form w-full">
      <header className="mb-6 space-y-1 text-center lg:text-start">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
          {title}
        </h1>
        {description ? (
          <p className="text-sm text-muted">{description}</p>
        ) : null}
      </header>
      {children}
    </section>
  );
}
