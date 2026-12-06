import { createContext, useContext, type AnchorHTMLAttributes, type ReactNode } from "react";

export const Navigation = createContext<(path: string) => void>(() => {});

export function Link({ to, children, onClick, ...attributes }: AnchorHTMLAttributes<HTMLAnchorElement> & {
  to: string;
  children: ReactNode;
}) {
  const navigate = useContext(Navigation);
  return <a {...attributes} href={to} onClick={(event) => {
    onClick?.(event);
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    navigate(to);
  }}>{children}</a>;
}

export function EmptyState({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return <section className="panel empty">
    <h2>{title}</h2>
    <p>{children}</p>
    {action}
  </section>;
}
