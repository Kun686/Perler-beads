export type GridPoint = {
  x: number;
  y: number;
};

export function interpolateGridLine(start: GridPoint, end: GridPoint): GridPoint[] {
  if (start.x > end.x || (start.x === end.x && start.y > end.y)) {
    return interpolateGridLine(end, start).reverse();
  }

  const points: GridPoint[] = [];
  let x = start.x;
  let y = start.y;
  const deltaX = Math.abs(end.x - start.x);
  const deltaY = Math.abs(end.y - start.y);
  const stepX = start.x <= end.x ? 1 : -1;
  const stepY = start.y <= end.y ? 1 : -1;

  if (deltaX >= deltaY) {
    let error = Math.floor(deltaX / 2);

    while (x !== end.x) {
      points.push({ x, y });
      x += stepX;
      error -= deltaY;
      if (error < 0) {
        y += stepY;
        error += deltaX;
      }
    }
  } else {
    let error = Math.floor(deltaY / 2);

    while (y !== end.y) {
      points.push({ x, y });
      y += stepY;
      error -= deltaX;
      if (error < 0) {
        x += stepX;
        error += deltaY;
      }
    }
  }

  points.push({ x: end.x, y: end.y });
  return points;
}
