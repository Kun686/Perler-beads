import { BeadMark } from "./BeadMark";

type EmptyStateProps = {
  title: string;
  description: string;
};

export function EmptyState({ title, description }: EmptyStateProps) {
  return (
    <div className="empty-state">
      <BeadMark className="empty-state-mark" />
      <strong>{title}</strong>
      <span>{description}</span>
    </div>
  );
}
