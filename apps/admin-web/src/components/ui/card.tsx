import type { ReactNode } from 'react';

export type CardProps = {
  title?: string;
  description?: string;
  badge?: ReactNode;
  meta?: ReactNode;
  progress?: { done: number; total: number };
  actions?: ReactNode;
  children?: ReactNode;
  flush?: boolean;
  className?: string;
  onClick?: () => void;
  'aria-label'?: string;
};

/**
 * Surface card for panels and queue/list entity cards.
 */
export function Card({
  title,
  description,
  badge,
  meta,
  progress,
  actions,
  children,
  flush,
  className,
  onClick,
  'aria-label': ariaLabel,
}: CardProps) {
  const clickable = Boolean(onClick);
  const classNames = [
    'ui-card',
    clickable ? 'is-clickable' : null,
    flush ? 'is-flush' : null,
    className,
  ]
    .filter(Boolean)
    .join(' ');

  if (clickable && actions) {
    return (
      <section
        className={classNames}
        tabIndex={0}
        aria-label={ariaLabel ?? title}
        onClick={onClick}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && e.target === e.currentTarget) onClick?.();
        }}
      >
        <CardInner
          title={title}
          description={description}
          badge={badge}
          meta={meta}
          progress={progress}
          actions={
            <div
              onClick={(e) => e.stopPropagation()}
              onKeyDown={(e) => e.stopPropagation()}
            >
              {actions}
            </div>
          }
          flush={flush}
        >
          {children}
        </CardInner>
      </section>
    );
  }

  if (clickable) {
    return (
      <button
        type="button"
        className={classNames}
        onClick={onClick}
        aria-label={ariaLabel ?? title}
      >
        <CardInner
          title={title}
          description={description}
          badge={badge}
          meta={meta}
          progress={progress}
          flush={flush}
        >
          {children}
        </CardInner>
      </button>
    );
  }

  return (
    <section className={classNames} aria-label={ariaLabel ?? title}>
      <CardInner
        title={title}
        description={description}
        badge={badge}
        meta={meta}
        progress={progress}
        actions={actions}
        flush={flush}
      >
        {children}
      </CardInner>
    </section>
  );
}

function CardInner({
  title,
  description,
  badge,
  meta,
  progress,
  actions,
  children,
  flush,
}: Omit<CardProps, 'className' | 'onClick' | 'aria-label'>) {
  return (
    <>
      {title || badge || description || actions ? (
        <div className="ui-card-header">
          <div className="ui-card-header-main">
            {title ? <h2 className="ui-card-title">{title}</h2> : null}
            {description ? (
              <p className="ui-card-desc">{description}</p>
            ) : null}
          </div>
          <div className="ui-card-header-aside">
            {badge}
            {actions}
          </div>
        </div>
      ) : null}
      {meta ? <div className="ui-card-meta">{meta}</div> : null}
      {progress ? (
        <div className="ui-card-progress">
          <div className="ui-card-progress-bar">
            <span
              style={{
                width: `${progress.total ? (100 * progress.done) / progress.total : 0}%`,
              }}
            />
          </div>
          <span>
            {progress.done}/{progress.total} steps
          </span>
        </div>
      ) : null}
      {children ? (
        <div className={flush ? 'ui-card-body-flush' : 'ui-card-body'}>
          {children}
        </div>
      ) : null}
    </>
  );
}
