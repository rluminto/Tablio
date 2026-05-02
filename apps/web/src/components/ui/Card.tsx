import { ReactNode } from "react";

interface CardProps {
  title?: string;
  subtitle?: string;
  children: ReactNode;
  className?: string;
  actions?: ReactNode;
  badge?: ReactNode;
}

export default function Card({
  title,
  subtitle,
  children,
  className = "",
  actions,
  badge,
}: CardProps) {
  return (
    <div className={`card ${className}`}>
      {(title || actions || badge) && (
        <div className="card-header">
          <div className="card-header-content">
            {title && <h3 className="card-title">{title}</h3>}
            {subtitle && <p className="card-subtitle">{subtitle}</p>}
          </div>
          {badge && <div className="card-badge">{badge}</div>}
          {actions && <div className="card-actions">{actions}</div>}
        </div>
      )}
      <div className="card-body">{children}</div>
    </div>
  );
}
