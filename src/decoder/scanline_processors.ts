import { determineOtsuThreshold } from '../common/cv_utils';
import { configurationError } from '../quagga/Exception';
import type { QuaggaJSScanlineFunction, QuaggaJSScanlineProcessor } from '../../type-definitions/quagga';

type Samples = Parameters<QuaggaJSScanlineFunction>[0];

// Process a private sample buffer in place to avoid allocating another array per pass.
/* eslint-disable no-param-reassign */
function applyThreshold(line: number[], threshold: number) {
    for (let i = 0; i < line.length; i++) {
        line[i] = line[i] > threshold ? 0 : 1;
    }
    return { line, threshold };
}

export function midpoint(offset = 0): QuaggaJSScanlineFunction {
    if (!Number.isFinite(offset) || Math.abs(offset) > 255) {
        throw configurationError('midpoint offset must be a number between -255 and 255');
    }
    return ({ line, min, max }) => {
        const threshold = Math.max(0, Math.min(255, (min + max) / 2 + offset));
        return applyThreshold(line, threshold);
    };
}

export function otsu({ line }: Samples) {
    return applyThreshold(line, determineOtsuThreshold({ data: line }));
}

const Slope = {
    DIR: {
        UP: 1,
        DOWN: -1,
    },
};

// The original Bresenham.toBinaryLine algorithm is the first processor by default.
// Follow local brightness changes between successive peaks and valleys.
export function adaptive({ line, min, max }: Samples) {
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
            threshold = Math.trunc(extrema[i].val + ((extrema[i + 1].val - extrema[i].val) / 3) * 2);
        } else {
            threshold = Math.trunc(extrema[i + 1].val + ((extrema[i].val - extrema[i + 1].val) / 3));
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

/* eslint-enable no-param-reassign */

export const ScanlineProcessors = { adaptive, midpoint, otsu };

const namedProcessors = new Map<string, QuaggaJSScanlineFunction[]>([
    ['adaptive', [adaptive]],
    ['midpoint', [0, 48, 64, -24, 16, 88].map(midpoint)],
    ['otsu', [otsu]],
]);

export function resolveScanlineProcessors(entries: QuaggaJSScanlineProcessor[] = ['adaptive', 'midpoint']) {
    if (!Array.isArray(entries)) {
        throw configurationError('decoder.scanlineProcessors must be an array');
    }
    const processors: QuaggaJSScanlineFunction[] = [];
    for (let i = 0; i < entries.length; i++) {
        const entry = entries[i];
        const named = typeof entry === 'string' && namedProcessors.get(entry);
        if (named) {
            processors.push(...named);
        } else if (typeof entry === 'function' && !Object.is(entry, midpoint)) {
            processors.push(entry);
        } else {
            throw configurationError(
                `Invalid decoder.scanlineProcessors[${i}]. Use a name or function, e.g. midpoint(0).`,
            );
        }
    }
    return processors;
}
