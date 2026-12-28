import type { AdjacentLineOptions, QuaggaJSConfigObject } from '../../type-definitions/quagga';
import type { Barcode } from '../reader/barcode_reader';
import clipScanline from './clip_scanline';

type Line = Parameters<typeof clipScanline>[0];
type Point = Line[0];
type Read = Pick<Barcode, 'code' | 'start' | 'direction'>;

function checkCount(value: number | undefined, path: string): void {
    if (value !== undefined && (!Number.isInteger(value) || value < 0 || value > 6)) {
        throw new TypeError(`${path}.adjacentLineChecks must be an integer from 0 to 6`);
    }
}

// Validate before starting the camera or replacing a working reader list.
export default function validateAdjacentLineSettings(decoder: QuaggaJSConfigObject['decoder']): void {
    checkCount(decoder?.adjacentLineChecks, 'decoder');
    decoder?.readers?.forEach((reader, index) => {
        if (typeof reader === 'object') {
            checkCount(reader.config?.adjacentLineChecks, `decoder.readers[${index}].config`);
        }
    });
}

function samePixels(a: Line, b: Line): boolean {
    return a.every((point, i) => Math.trunc(point.x) === Math.trunc(b[i].x)
        && Math.trunc(point.y) === Math.trunc(b[i].y));
}

// Bresenham samples in increasing order along the dominant axis, even when
// the reader subsequently decodes the pattern in reverse.
function firstSample(line: Line, axis: 'x' | 'y'): number {
    return Math.trunc(Math.min(line[0][axis], line[1][axis]));
}

export function confirmAdjacentLines(
    line: Line, size: Point, result: Read, requiredMatches: number,
    decode: (adjacent: Line) => Read | null,
    { spacing = 'dominantAxis', startTolerance = 0 }: AdjacentLineOptions = {},
): boolean {
    const dx = line[1].x - line[0].x;
    const dy = line[1].y - line[0].y;
    // Both steps are perpendicular. At 45 degrees the components have magnitude
    // 1 / sqrt(2) for a unit-distance step, or 1 for a dominant-axis step.
    const scale = spacing === 'euclidean' ? Math.hypot(dx, dy) : Math.max(Math.abs(dx), Math.abs(dy));
    if (!scale) {
        return false;
    }
    const stepX = -dy / scale;
    const stepY = dx / scale;
    const axis = Math.abs(dx) >= Math.abs(dy) ? 'x' : 'y';
    const seen = [line];
    let matches = 0;
    for (const offset of [-1, 1, -2, 2, -3, 3]) {
        const shift = ({ x, y }: Point) => ({ x: x + offset * stepX, y: y + offset * stepY });
        const shifted: Line = [shift(line[0]), shift(line[1])];
        const adjacent = clipScanline(shifted, size);
        // A diagonal offset can truncate to the same endpoints. A line
        // must never confirm itself or contribute more than one match.
        if (!adjacent || seen.some((previous) => samePixels(previous, adjacent))) {
            continue;
        }
        seen.push(adjacent);
        const neighbor = decode(adjacent);
        if (!neighbor || neighbor.code !== result.code || neighbor.direction !== result.direction) {
            continue;
        }
        const removed = firstSample(adjacent, axis) - firstSample(shifted, axis);
        const expectedStart = removed ? result.start - removed : result.start;
        if (neighbor.start === expectedStart || (startTolerance && Math.abs(neighbor.start - expectedStart) <= startTolerance)) {
            matches++;
            if (matches >= requiredMatches) {
                return true;
            }
        }
    }
    return false;
}
