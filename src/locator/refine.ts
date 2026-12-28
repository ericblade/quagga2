import type ImageWrapper from '../common/image_wrapper';

export interface LocatorPatch {
    index: number;
    pos: { x: number; y: number };
    rad: number;
}

type Image = Pick<ImageWrapper, 'size' | 'data'>;
type Box = number[][];

const MIN_COHERENCE = 0.75;
const MAX_ANGLE = (3 * Math.PI) / 180;
const MIN_SPAN = 2 / 3;

// Sum the Scharr responses over one quadrant. The strongest brightness change
// runs across the bars, so compare its perpendicular with the patch's bar angle.
function agrees(image: Image, angle: number, left: number, top: number, right: number, bottom: number): boolean {
    const { data, size: { x: width, y: height } } = image;
    let energy = 0;
    let horizontal = 0;
    let diagonal = 0;
    // Leave a one-pixel margin for the 3 x 3 kernel.
    for (let y = Math.max(top, 1); y < Math.min(bottom, height - 1); y++) {
        for (let x = Math.max(left, 1); x < Math.min(right, width - 1); x++) {
            const i = y * width + x;
            const above = i - width;
            const below = i + width;
            // Scharr weights 3:10:3, divided by 10. Coherence is scale independent.
            const gx = data[i + 1] - data[i - 1]
                + 0.3 * (data[below + 1] - data[below - 1] + data[above + 1] - data[above - 1]);
            const gy = data[below] - data[above]
                + 0.3 * (data[below + 1] - data[above + 1] + data[below - 1] - data[above - 1]);
            horizontal += gy * gy - gx * gx;
            diagonal -= 2 * gx * gy;
            energy += gx * gx + gy * gy;
        }
    }
    if (!energy || Math.hypot(horizontal, diagonal) < MIN_COHERENCE * energy) return false;

    // Bar directions repeat every half turn.
    const delta = Math.atan2(diagonal, horizontal) / 2 - angle;
    return Math.abs(delta - Math.PI * Math.round(delta / Math.PI)) <= MAX_ANGLE;
}

export function supportsAngle(image: Image, patch: LocatorPatch, size: number, scale: number): boolean {
    const x = patch.pos.x * scale;
    const y = patch.pos.y * scale;
    const side = size * scale;
    const mid = Math.floor(side / 2);
    let matches = 0;
    for (let i = 0; i < 4; i++) {
        const left = i % 2 === 0;
        const top = i < 2;
        const x0 = x + (left ? 0 : mid);
        const y0 = y + (top ? 0 : mid);
        const x1 = x + (left ? mid : side);
        const y1 = y + (top ? mid : side);
        if (agrees(image, patch.rad, x0, y0, x1, y1)) {
            matches++;
            if (matches === 2) return true;
        }
    }
    return false;
}

// Project the supporting patches onto the original scan direction. A small
// cluster near one end can be text or a fragment of the barcode.
export function spansBarcode(box: Box, patches: LocatorPatch[], size: number, scale: number): boolean {
    const [x, y] = box[0];
    const dx = box[3][0] - x;
    const dy = box[3][1] - y;
    const lengthSquared = dx * dx + dy * dy;
    if (!lengthSquared) return false;

    let start = 1;
    let end = 0;
    patches.forEach(({ pos }) => {
        [pos.x, pos.x + size].forEach((px) => {
            [pos.y, pos.y + size].forEach((py) => {
                const projection = ((px * scale - x) * dx + (py * scale - y) * dy) / lengthSquared;
                start = Math.min(start, projection);
                end = Math.max(end, projection);
            });
        });
    });
    return Math.min(end, 1) - Math.max(start, 0) >= MIN_SPAN;
}
