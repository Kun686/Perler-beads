import { ImagePlus } from "lucide-react";
import { BeadMark } from "./BeadMark";

type EmptyStateProps = {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
};

export function EmptyState({ title, description, actionLabel, onAction }: EmptyStateProps) {
  return (
    <div className="empty-state">
      <BeadMark className="empty-state-mark" />
      <strong>{title}</strong>
      <span>{description}</span>
      {actionLabel && onAction ? (
        <button type="button" className="primary-button empty-state-action" onClick={onAction}>
          <ImagePlus size={18} aria-hidden="true" />
          {actionLabel}
        </button>
      ) : null}
    </div>
  );
}
