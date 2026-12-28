// Bresenham samples grayscale pixels along a line. The decoder passes those
// samples to a scan-line processor to classify each pixel as light or dark.
const Bresenham = {};

// Use integer pixel coordinates. A tie is sampled in increasing x order.
export function getScanAxis(x0, y0, x1, y1) {
    return Math.abs(y1 - y0) > Math.abs(x1 - x0) ? 'y' : 'x';
}

/**
 * Scans a line of the given image from point p1 to p2 and returns a result object containing
 * gray-scale values (0-255) of the underlying pixels in addition to the min
 * and max values.
 * @param {{ data: ArrayLike<number>, size: { x: number } }} imageWrapper
 * @param {Object} p1 The start point {x,y}
 * @param {Object} p2 The end point {x,y}
 * @returns {{line: number[], min: number, max: number}}
 */
Bresenham.getBarcodeLine = function (imageWrapper, p1, p2) {
    /* eslint-disable no-bitwise */
    let x0 = p1.x | 0;
    let y0 = p1.y | 0;
    let x1 = p2.x | 0;
    let y1 = p2.y | 0;
    /* eslint-disable no-bitwise */
    const steep = getScanAxis(x0, y0, x1, y1) === 'y';
    let error;
    let y;
    let tmp;
    let x;
    /** @type {number[]} */
    const line = [];
    const imageData = imageWrapper.data;
    const width = imageWrapper.size.x;
    let val;
    let min = 255;
    let max = 0;

    function read(a, b) {
        val = imageData[b * width + a];
        min = val < min ? val : min;
        max = val > max ? val : max;
        line.push(val);
    }

    if (steep) {
        tmp = x0;
        x0 = y0;
        y0 = tmp;

        tmp = x1;
        x1 = y1;
        y1 = tmp;
    }
    if (x0 > x1) {
        tmp = x0;
        x0 = x1;
        x1 = tmp;

        tmp = y0;
        y0 = y1;
        y1 = tmp;
    }
    const deltaX = x1 - x0;
    const deltaY = Math.abs(y1 - y0);
    error = (deltaX / 2) | 0;
    y = y0;
    const yStep = y0 < y1 ? 1 : -1;
    for (x = x0; x < x1; x++) {
        if (steep) {
            read(y, x);
        } else {
            read(x, y);
        }
        error -= deltaY;
        if (error < 0) {
            y += yStep;
            error += deltaX;
        }
    }

    return {
        line,
        min,
        max,
    };
};

/**
 * Used for development only
 */
Bresenham.debug = {
    printFrequency(line, canvas) {
        let i;
        const ctx = canvas.getContext('2d');
        // eslint-disable-next-line no-param-reassign
        canvas.width = line.length;
        // eslint-disable-next-line no-param-reassign
        canvas.height = 256;

        ctx.beginPath();
        ctx.strokeStyle = 'blue';
        for (i = 0; i < line.length; i++) {
            ctx.moveTo(i, 255);
            ctx.lineTo(i, 255 - line[i]);
        }
        ctx.stroke();
        ctx.closePath();
    },

    printPattern(line, canvas) {
        const ctx = canvas.getContext('2d'); let
            i;

        // eslint-disable-next-line no-param-reassign
        canvas.width = line.length;
        ctx.fillColor = 'black';
        for (i = 0; i < line.length; i++) {
            if (line[i] === 1) {
                ctx.fillRect(i, 0, 1, 100);
            }
        }
    },
};

export default Bresenham;
