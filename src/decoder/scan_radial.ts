import { BarcodeDirection } from '../reader/barcode_reader';
import I2of5Reader from '../reader/i2of5_reader';
import { getScanAxis } from './bresenham';
import type resolveScanlineExtensions from './scanline_extensions';
import type { QuaggaJSScanlineFunction } from '../../type-definitions/quagga';

interface Point {
    x: number;
    y: number;
}

type Samples = Parameters<QuaggaJSScanlineFunction>[0];

interface ReaderEntry {
    reader: unknown;
    requiredMatches: number;
}

interface RadialPass {
    extensions: ReturnType<typeof resolveScanlineExtensions>;
    processors: QuaggaJSScanlineFunction[];
    sample: (line: Point[]) => Samples;
}

function spokeEnd(center: Point, size: Point, radius: number, angle: number) {
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    // A horizontal or vertical spoke never hits the parallel image edges.
    function distance(origin: number, limit: number, delta: number) {
        if (!delta) return Infinity;
        return delta > 0 ? (limit - 1 - origin) / delta : -origin / delta;
    }
    const length = Math.min(
        radius,
        distance(center.x, size.x, dx),
        distance(center.y, size.y, dy),
    );
    // Even the shortest I2of5 symbol needs 4 start, 10 data and 3 stop elements.
    if (length < 17) return null;
    return { x: center.x + length * dx, y: center.y + length * dy };
}

function readSpoke(samples: Samples, processors: QuaggaJSScanlineFunction[], readers: ReaderEntry[]) {
    for (const processor of processors) {
        const barcodeLine = processor({ ...samples, line: samples.line.slice() });
        for (const { reader, requiredMatches } of readers) {
            if (!(reader instanceof I2of5Reader)) continue;
            const result = reader.decodeCircularPattern(barcodeLine.line);
            if (result) {
                return {
                    reader, result, barcodeLine, requiredMatches,
                };
            }
        }
    }
    return null;
}

export default function scanRadial(
    box: ArrayLike<number>[],
    size: Point,
    { sample, processors, extensions }: RadialPass,
    readers: ReaderEntry[],
) {
    if (!processors.length || !readers.some(({ reader }) => reader instanceof I2of5Reader)) return null;
    const center = {
        x: box.reduce((sum, p) => sum + p[0], 0) / 4,
        y: box.reduce((sum, p) => sum + p[1], 0) / 4,
    };
    if (center.x < 0 || center.y < 0 || center.x >= size.x || center.y >= size.y) return null;
    const radius = Math.max(...box.map((p) => Math.hypot(p[0] - center.x, p[1] - center.y)));
    const votes = new Map<I2of5Reader, Map<string, number>>();
    const voted = new Set<number>();
    const sampled = new Set<number>();
    for (const [index, { extension, slices }] of extensions.entries()) {
        // Offset retries a quarter step in alternating directions. With the default
        // 16/8/8 slices this fills the gaps in the first pass for 32 distinct spokes.
        const retryPhase = index % 2 ? 0.25 : 0.75;
        const phase = index === 0 ? 0 : retryPhase;
        for (let i = 0; i < slices; i++) {
            const turn = (i + phase) / slices;
            if (voted.has(turn)) continue;
            const angle = turn * 2 * Math.PI;
            const outer = spokeEnd(center, size, radius * (1 + extension), angle);
            if (!outer) continue;
            // Different extensions can clip to the same pixels at the image edge.
            const pixel = (Math.trunc(outer.y) * size.x) + Math.trunc(outer.x);
            if (sampled.has(pixel)) continue;
            sampled.add(pixel);
            const line = [outer, center];
            const samples = sample(line);
            const { trunc } = Math;
            const axis = getScanAxis(trunc(outer.x), trunc(outer.y), trunc(center.x), trunc(center.y));
            // Bresenham samples in increasing axis order. Read each spoke inward.
            if (outer[axis] > center[axis]) samples.line.reverse();
            const hit = readSpoke(samples, processors, readers);
            if (!hit) continue;
            voted.add(turn);
            const {
                reader, result, barcodeLine, requiredMatches,
            } = hit;
            const counts = votes.get(reader) ?? new Map<string, number>();
            votes.set(reader, counts);
            const count = (counts.get(result.code) ?? 0) + 1;
            counts.set(result.code, count);
            if (count > requiredMatches) {
                return {
                    line,
                    barcodeLine,
                    angle: Math.atan2(center.y - outer.y, center.x - outer.x),
                    codeResult: { ...result, direction: BarcodeDirection.Forward },
                };
            }
        }
    }
    return null;
}
