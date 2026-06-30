import type { BeadPattern } from "../types/pattern";

type ColorStatsTableProps = {
  pattern: BeadPattern | null;
};

export function ColorStatsTable({ pattern }: ColorStatsTableProps) {
  if (!pattern) {
    return <p className="muted">生成图纸后显示每种颜色需要的豆子数量。</p>;
  }

  const rows = [...pattern.palette]
    .filter((color) => (pattern.colorCounts[color.id] ?? 0) > 0)
    .sort(
      (a, b) =>
        (pattern.colorCounts[b.id] ?? 0) - (pattern.colorCounts[a.id] ?? 0) ||
        a.code.localeCompare(b.code)
    );
  const countedTotal = rows.reduce((sum, color) => sum + (pattern.colorCounts[color.id] ?? 0), 0);

  return (
    <div className="stats-stack">
      <dl className="summary-grid">
        <div>
          <dt>总豆子</dt>
          <dd>{pattern.totalBeads.toLocaleString()}</dd>
        </div>
        <div>
          <dt>板子数量</dt>
          <dd>{pattern.board.total}</dd>
        </div>
        <div>
          <dt>分板</dt>
          <dd>{pattern.board.columns} x {pattern.board.rows}</dd>
        </div>
        <div>
          <dt>统计校验</dt>
          <dd>{countedTotal.toLocaleString()}</dd>
        </div>
      </dl>

      <div className="table-scroll">
        <table className="color-table">
          <thead>
            <tr>
              <th>编号</th>
              <th>颜色</th>
              <th>名称</th>
              <th>HEX</th>
              <th>数量</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((color) => (
              <tr key={color.id}>
                <td>{color.code}</td>
                <td>
                  <span
                    className="color-swatch"
                    style={{ backgroundColor: color.hex }}
                    aria-label={`${color.name} 色块`}
                  />
                </td>
                <td>{color.name}</td>
                <td>{color.hex}</td>
                <td>{(pattern.colorCounts[color.id] ?? 0).toLocaleString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
