interface Point { x: number; y: number }

// Clip along the line so a rotated scan keeps its angle. Bresenham excludes
// the far endpoint, so a full row or column can end at width or height.
export default function clipScanline(
    line: [Point, Point],
    size: Point,
    requireFullLine = false,
): [Point, Point] | null {
    const [a, b] = line;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    // Fractional positions in the final pixel still truncate to a valid index.
    const maxX = dy === 0 ? size.x : size.x * (1 - Number.EPSILON);
    const maxY = dx === 0 ? size.y : size.y * (1 - Number.EPSILON);
    let start = 0;
    let end = 1;

    // Intersect the segment's parameter range with each pair of image edges.
    function intersect(origin: number, delta: number, limit: number) {
        if (!delta) return origin >= 0 && origin <= limit;
        const near = -origin / delta;
        const far = (limit - origin) / delta;
        start = Math.max(start, Math.min(near, far));
        end = Math.min(end, Math.max(near, far));
        return start < end;
    }

    if (!intersect(a.x, dx, maxX) || !intersect(a.y, dy, maxY)) return null;
    if (requireFullLine && (start > 0 || end < 1)) return null;
    const point = (t: number) => ({
        x: Math.max(0, Math.min(maxX, a.x + dx * t)),
        y: Math.max(0, Math.min(maxY, a.y + dy * t)),
    });
    const first = start === 0 ? a : point(start);
    const last = end === 1 ? b : point(end);
    if (Math.trunc(first.x) === Math.trunc(last.x) && Math.trunc(first.y) === Math.trunc(last.y)) return null;
    return [first, last];
}
