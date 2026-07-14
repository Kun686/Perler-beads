type BeadMarkProps = { className?: string };

export function BeadMark({ className = "" }: BeadMarkProps) {
  return (
    <span className={["bead-mark", className].filter(Boolean).join(" ")} aria-hidden="true">
      {Array.from({ length: 5 }, (_, index) => (
        <span className="bead-mark-dot" key={index} />
      ))}
    </span>
  );
}
