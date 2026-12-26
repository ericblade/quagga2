import { determineOtsuThreshold } from '../common/cv_utils';

function applyThreshold(line, threshold) {
    for (let i = 0; i < line.length; i++) {
        line[i] = line[i] > threshold ? 0 : 1;
    }
    return { line, threshold };
}

export function midpoint(offset = 0) {
    if (!Number.isFinite(offset) || Math.abs(offset) > 255) {
        throw new TypeError('midpoint offset must be a number between -255 and 255');
    }
    return ({ line, min, max }) => {
        const threshold = Math.max(0, Math.min(255, (min + max) / 2 + offset));
        return applyThreshold(line, threshold);
    };
}

export function otsu({ line }) {
    return applyThreshold(line, determineOtsuThreshold({ data: line }));
}

const Slope = {
    DIR: {
        UP: 1,
        DOWN: -1,
    },
};

// Follow local brightness changes between successive peaks and valleys.
export function adaptive({ line, min, max }) {
    let slope;
    let slope2;
    const center = min + (max - min) / 2;
    const extrema = [];
    let currentDir;
    let dir;
    let threshold = (max - min) / 12;
    const rThreshold = -threshold;
    let i;
    let j;

    // 1. find extrema
    currentDir = line[0] > center ? Slope.DIR.UP : Slope.DIR.DOWN;
    extrema.push({
        pos: 0,
        val: line[0],
    });
    for (i = 0; i < line.length - 2; i++) {
        slope = (line[i + 1] - line[i]);
        slope2 = (line[i + 2] - line[i + 1]);
        if ((slope + slope2) < rThreshold && line[i + 1] < (center * 1.5)) {
            dir = Slope.DIR.DOWN;
        } else if ((slope + slope2) > threshold && line[i + 1] > (center * 0.5)) {
            dir = Slope.DIR.UP;
        } else {
            dir = currentDir;
        }

        if (currentDir !== dir) {
            extrema.push({
                pos: i,
                val: line[i],
            });
            currentDir = dir;
        }
    }
    extrema.push({
        pos: line.length,
        val: line[line.length - 1],
    });

    for (j = extrema[0].pos; j < extrema[1].pos; j++) {
        line[j] = line[j] > center ? 0 : 1;
    }

    // iterate over extrema and convert to binary based on avg between minmax
    for (i = 1; i < extrema.length - 1; i++) {
        if (extrema[i + 1].val > extrema[i].val) {
            threshold = (extrema[i].val + ((extrema[i + 1].val - extrema[i].val) / 3) * 2) | 0;
        } else {
            threshold = (extrema[i + 1].val + ((extrema[i].val - extrema[i + 1].val) / 3)) | 0;
        }

        for (j = extrema[i].pos; j < extrema[i + 1].pos; j++) {
            line[j] = line[j] > threshold ? 0 : 1;
        }
    }

    return {
        line,
        threshold,
    };
}

export const ScanlineProcessors = { adaptive, midpoint, otsu };

const namedProcessors = new Map([
    ['adaptive', [adaptive]],
    ['midpoint', [0, 48, 64, -24, 16].map(midpoint)],
    ['otsu', [otsu]],
]);

/** @param {Array<string|Function>} [entries] */
export function resolveScanlineProcessors(entries = ['adaptive', 'midpoint']) {
    if (!Array.isArray(entries)) {
        throw new TypeError('decoder.scanlineProcessors must be an array');
    }
    const processors = [];
    for (const entry of entries) {
        if (namedProcessors.has(entry)) {
            processors.push(...namedProcessors.get(entry));
        } else if (typeof entry === 'function' && entry !== midpoint) {
            processors.push(entry);
        } else {
            throw new TypeError('Expected adaptive, midpoint, otsu or a scan-line function. Call midpoint(offset) first.');
        }
    }
    return processors;
}
