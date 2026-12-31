import { configurationError } from '../quagga/Exception';
import { getScanAxis } from './bresenham';
import clipScanline from './clip_scanline';
import type { AdjacentLineOptions, QuaggaJSConfigObject } from '../../type-definitions/quagga';
import type { Barcode } from '../reader/barcode_reader';

type Line = Parameters<typeof clipScanline>[0];
type Point = Line[0];
type Read = Pick<Barcode, 'code' | 'start' | 'direction'>;

function checkCount(value: number | undefined, path: string): void {
    if (value !== undefined && (!Number.isInteger(value) || value < 0 || value > 6)) {
        throw configurationError(`${path}.adjacentLineChecks must be an integer from 0 to 6`);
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

// Bresenham starts at the smaller coordinate on the dominant pixel axis.
function scanOrder([a, b]: Line) {
    const axis = getScanAxis(Math.trunc(a.x), Math.trunc(a.y), Math.trunc(b.x), Math.trunc(b.y));
    return { axis, first: a[axis] < b[axis] ? 0 : 1 } as const;
}

export function confirmAdjacentLines(
    line: Line,
    size: Point,
    result: Read,
    requiredMatches: number,
    decode: (adjacent: Line, reverseSamples: boolean) => Read | null,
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
    const { first } = scanOrder(line);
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
        // Near a descending diagonal, rounding can switch axes and therefore
        // which endpoint is sampled first. Align the samples before decoding.
        const { axis, first: adjacentFirst } = scanOrder(adjacent);
        const neighbor = decode(adjacent, adjacentFirst !== first);
        if (!neighbor || neighbor.code !== result.code || neighbor.direction !== result.direction) {
            continue;
        }
        // Account for clipping at the start of the aligned samples.
        const removed = Math.abs(Math.trunc(adjacent[first][axis]) - Math.trunc(shifted[first][axis]));
        const expectedStart = removed ? result.start - removed : result.start;
        if (neighbor.start === expectedStart
            || (startTolerance && Math.abs(neighbor.start - expectedStart) <= startTolerance)) {
            matches++;
            if (matches >= requiredMatches) {
                return true;
            }
        }
    }
    return false;
}
