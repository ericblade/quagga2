/* eslint-disable import/no-cycle */

/**
 * Barcode Decoder Module
 *
 * This module handles the decoding of barcodes using configured readers.
 *
 * READER ORDER GUARANTEE:
 * Readers are processed in the exact order they are specified in the `readers`
 * config array. The first reader to successfully decode the barcode wins.
 *
 * Example:
 *   readers: ['ean_reader', 'upc_e_reader', 'code_128_reader']
 *
 * Decoding order:
 *   1. ean_reader attempts to decode
 *   2. If ean_reader returns null, upc_e_reader attempts to decode
 *   3. If upc_e_reader returns null, code_128_reader attempts to decode
 *   4. First non-null result is returned
 *
 * EXTERNAL READERS:
 * External readers must be registered via registerReader() before use.
 * Once registered, they follow the same ordering rules as built-in readers.
 * Their position in the `readers` array determines their priority.
 *
 * To prioritize an external reader:
 *   Quagga.registerReader('my_reader', MyReader);
 *   config.decoder.readers = ['my_reader', 'ean_reader']; // my_reader tried first
 */

import ImageDebug from '../common/image_debug';
import TwoOfFiveReader from '../reader/2of5_reader';
import CodabarReader from '../reader/codabar_reader';
import Code128Reader from '../reader/code_128_reader';
import Code32Reader from '../reader/code_32_reader';
import Code39Reader from '../reader/code_39_reader';
import Code39VINReader from '../reader/code_39_vin_reader';
import Code93Reader from '../reader/code_93_reader';
import EAN2Reader from '../reader/ean_2_reader';
import EAN5Reader from '../reader/ean_5_reader';
import EAN8Reader from '../reader/ean_8_reader';
import EANReader from '../reader/ean_reader';
import I2of5Reader from '../reader/i2of5_reader';
import PharmacodeReader from '../reader/pharmacode_reader';
import UPCEReader from '../reader/upc_e_reader';
import UPCReader from '../reader/upc_reader';
import Bresenham from './bresenham';
import { resolveScanlineProcessors } from './scanline_processors';
import { resolveScanlineExtensions } from './scanline_extensions';

const READERS = {
    code_128_reader: Code128Reader,
    ean_reader: EANReader,
    ean_5_reader: EAN5Reader,
    ean_2_reader: EAN2Reader,
    ean_8_reader: EAN8Reader,
    code_39_reader: Code39Reader,
    code_39_vin_reader: Code39VINReader,
    codabar_reader: CodabarReader,
    upc_reader: UPCReader,
    upc_e_reader: UPCEReader,
    i2of5_reader: I2of5Reader,
    '2of5_reader': TwoOfFiveReader,
    code_93_reader: Code93Reader,
    code_32_reader: Code32Reader,
    pharmacode_reader: PharmacodeReader,
};

/** @param {(string | import('../../type-definitions/quagga').QuaggaJSReaderConfig)[]} readers */
function validateReaders(readers) {
    readers.forEach((reader) => {
        const names = typeof reader === 'string'
            ? [reader]
            : [reader?.format, ...(reader?.config?.supplements || [])];
        names.forEach((name) => {
            if (!Object.prototype.hasOwnProperty.call(READERS, name)) {
                throw new Error(`Unknown barcode reader "${name}" in decoder.readers`);
            }
        });
    });
}

export default {
    validateReaders,
    /**
     * Registers an external/custom barcode reader.
     * Once registered, the reader can be used in config.readers array.
     * The reader's position in config.readers determines its decoding priority.
     *
     * @param name - The identifier to use in config.readers (e.g., 'my_custom_reader')
     * @param reader - The reader class (must extend BarcodeReader)
     *
     * @example
     * // Register a custom reader
     * BarcodeDecoder.registerReader('my_reader', MyCustomReader);
     *
     * // Use it with high priority (first in array)
     * config.decoder.readers = ['my_reader', 'ean_reader', 'code_128_reader'];
     */
    registerReader: (name, reader) => {
        READERS[name] = reader;
    },
    create(config, inputImageWrapper) {
        const _canvas = {
            ctx: {
                frequency: null,
                pattern: null,
                overlay: null,
            },
            dom: {
                frequency: null,
                pattern: null,
                overlay: null,
            },
        };
        const _barcodeReaders = [];

        initCanvas();
        initReaders();
        initConfig();

        function initCanvas() {
            if (typeof ENV !== 'undefined' && ENV.development && typeof document !== 'undefined') {
                const $debug = document.querySelector('#debug.detection');
                _canvas.dom.frequency = document.querySelector('canvas.frequency');
                if (!_canvas.dom.frequency) {
                    _canvas.dom.frequency = document.createElement('canvas');
                    _canvas.dom.frequency.className = 'frequency';
                    if ($debug) {
                        $debug.appendChild(_canvas.dom.frequency);
                    }
                }
                if (typeof ENV !== 'undefined' && ENV.development && config.debug?.printReaderInfo) {
                    console.debug('* barcode decoder initCanvas getcontext 2d');
                }
                _canvas.ctx.frequency = _canvas.dom.frequency.getContext('2d');

                _canvas.dom.pattern = document.querySelector('canvas.patternBuffer');
                if (!_canvas.dom.pattern) {
                    _canvas.dom.pattern = document.createElement('canvas');
                    _canvas.dom.pattern.className = 'patternBuffer';
                    if ($debug) {
                        $debug.appendChild(_canvas.dom.pattern);
                    }
                }
                _canvas.ctx.pattern = _canvas.dom.pattern.getContext('2d');

                _canvas.dom.overlay = document.querySelector('canvas.drawingBuffer');
                if (_canvas.dom.overlay) {
                    _canvas.ctx.overlay = _canvas.dom.overlay.getContext('2d');
                }
            }
        }

        /**
         * Initializes barcode readers from config.readers array.
         * Readers are instantiated and stored in the order they appear in config,
         * which determines their decoding priority (first in array = highest priority).
         */
        function initReaders() {
            config.readers.forEach((readerConfig) => {
                let reader;
                let configuration = {};
                let supplements = [];

                if (typeof readerConfig === 'object') {
                    reader = readerConfig.format;
                    configuration = readerConfig.config;
                } else if (typeof readerConfig === 'string') {
                    reader = readerConfig;
                }
                if (typeof ENV !== 'undefined' && ENV.development && config.debug?.printReaderInfo) {
                    console.log('Before registering reader: ', reader);
                }
                if (configuration.supplements) {
                    supplements = configuration
                        .supplements.map((supplement) => new READERS[supplement]());
                }
                try {
                    const readerObj = new READERS[reader](configuration, supplements);
                    _barcodeReaders.push(readerObj);
                } catch (err) {
                    console.error('* Error constructing reader ', reader, err);
                    throw err;
                }
            });
            if (typeof ENV !== 'undefined' && ENV.development && config.debug?.printReaderInfo) {
                console.log(`Registered Readers: ${_barcodeReaders
                    .map((reader) => JSON.stringify({ format: reader.FORMAT, config: reader.config }))
                    .join(', ')}`);
            }
        }

        function initConfig() {
            if (typeof ENV !== 'undefined' && ENV.development && typeof document !== 'undefined') {
                let i;
                const vis = [{
                    node: _canvas.dom.frequency,
                    prop: config.debug.showFrequency,
                }, {
                    node: _canvas.dom.pattern,
                    prop: config.debug.showPattern,
                }];

                for (i = 0; i < vis.length; i++) {
                    if (vis[i].prop === true) {
                        vis[i].node.style.display = 'block';
                    } else {
                        vis[i].node.style.display = 'none';
                    }
                }
            }
        }

        /**
         * extend the line on both ends
         * @param {Array} line
         * @param {Number} angle
         */
        function getExtendedLine(line, angle, ext) {
            function extendLine(amount) {
                const extension = {
                    y: amount * Math.sin(angle),
                    x: amount * Math.cos(angle),
                };
                /* eslint-disable no-param-reassign */
                line[0].y -= extension.y;
                line[0].x -= extension.x;
                line[1].y += extension.y;
                line[1].x += extension.x;
                /* eslint-enable no-param-reassign */
            }

            // check if inside image
            extendLine(ext);
            while (ext > 1 && (!inputImageWrapper.inImageWithBorder(line[0])
                    || !inputImageWrapper.inImageWithBorder(line[1]))) {
                // eslint-disable-next-line no-param-reassign
                ext -= Math.ceil(ext / 2);
                extendLine(-ext);
            }
            return line;
        }

        function getLine(box) {
            return [{
                x: (box[1][0] - box[0][0]) / 2 + box[0][0],
                y: (box[1][1] - box[0][1]) / 2 + box[0][1],
            }, {
                x: (box[3][0] - box[2][0]) / 2 + box[2][0],
                y: (box[3][1] - box[2][1]) / 2 + box[2][1],
            }];
        }

        /**
         * Confirm a decode on parallel scan lines on either side of the original.
         * A partial Pharmacode can share its first bar with the full symbol, so
         * each match must agree on the value, start position and reading direction.
         * Readers opt in with their static adjacentLineValidationMatches count.
         *
         * @param {Array} line Original scan line endpoints [p1, p2]
         * @param {Object} result Successful decode from the original scan line
         * @param {Object} reader Reader that produced the result
         * @param {Function} scanlineProcessor Processor used for the original line
         * @returns {boolean} True if validation is disabled or enough neighbors agree
         */
        function validateAdjacentLines(line, result, reader, scanlineProcessor) {
            const requiredMatches = reader.constructor.adjacentLineValidationMatches;
            if (!requiredMatches) {
                return true;
            }
            const dx = line[1].x - line[0].x;
            const dy = line[1].y - line[0].y;
            const scale = Math.max(Math.abs(dx), Math.abs(dy));
            if (!scale) {
                return false;
            }
            // Rotate the scan direction by 90 degrees. Advance one pixel on the
            // dominant axis so diagonal offsets never round to the same line.
            const stepX = -dy / scale;
            const stepY = dx / scale;
            const { size } = inputImageWrapper;
            // Full-frame scans can extend past both edges. Clip the template
            // before shifting it and account for the removed leading samples.
            let template = line;
            let expectedStart = result.start;
            if (dy === 0 || dx === 0) {
                const axis = dy === 0 ? 'x' : 'y';
                const first = Math.min(line[0][axis], line[1][axis]);
                expectedStart += Math.min(0, Math.trunc(first));
                template = line.map((point) => ({
                    ...point,
                    [axis]: Math.max(0, Math.min(size[axis] - 1, point[axis])),
                }));
            }
            let matches = 0;
            for (const offset of [-1, 1, -2, 2, -3, 3]) {
                const adjacent = template.map(({ x, y }) => ({
                    x: x + offset * stepX,
                    y: y + offset * stepY,
                }));
                if (adjacent.some(({ x, y }) => x < 0 || x >= size.x || y < 0 || y >= size.y)) {
                    continue;
                }
                const samples = scanlineProcessor(sampleLine(adjacent));
                const neighbor = reader.decodePattern(samples.line);
                if (neighbor && neighbor.start === expectedStart && neighbor.code === result.code
                    && neighbor.direction === result.direction) {
                    matches++;
                    if (matches >= requiredMatches) {
                        return true;
                    }
                }
            }
            return false;
        }

        /**
         * Attempts to decode a barcode from a scan line.
         * Readers are tried in order (as specified in config.readers).
         * The first reader to return a non-null result wins.
         * @param {Array} line The scan line to decode
         * @param {Object} pass Processor and optional grayscale samples for this pass
         * @returns {Object|null} Decoded result or null if no reader succeeded
         */
        function tryDecode(line, pass) {
            let result = null;
            let i;
            const samples = pass.sample(line);

            if (typeof ENV !== 'undefined' && ENV.development && config.debug.showFrequency) {
                if (_canvas.ctx.overlay) {
                    ImageDebug.drawPath(line, { x: 'x', y: 'y' }, _canvas.ctx.overlay, { color: 'red', lineWidth: 3 });
                }
                Bresenham.debug.printFrequency(samples.line, _canvas.dom.frequency);
            }

            const barcodeLine = pass.processor(samples);

            if (typeof ENV !== 'undefined' && ENV.development && config.debug.showPattern) {
                Bresenham.debug.printPattern(barcodeLine.line, _canvas.dom.pattern);
            }

            // Iterate readers in order - first successful decode wins
            let successfulReaderIndex = -1;
            for (i = 0; i < _barcodeReaders.length && result === null; i++) {
                // Provide image context to readers that want it (e.g., pharmacode PGM dumps)
                if (typeof _barcodeReaders[i].setImageWrapper === 'function') {
                    _barcodeReaders[i].setImageWrapper(inputImageWrapper);
                }
                result = _barcodeReaders[i].decodePattern(barcodeLine.line);
                if (result !== null) {
                    successfulReaderIndex = i;
                }
            }
            if (result === null) {
                return null;
            }

            const reader = _barcodeReaders[successfulReaderIndex];
            if (!validateAdjacentLines(line, result, reader, pass.processor)) {
                return null;
            }

            return {
                codeResult: result,
                barcodeLine,
            };
        }

        /**
         * This method slices the given area apart and tries to detect a barcode-pattern
         * for each slice. It returns the decoded barcode, or null if nothing was found
         * @param {Array} box
         * @param {Array} line
         * @param {Number} lineAngle
         * @param {Object} pass Current scan-line pass
         */
        function tryDecodeBruteForce(box, line, lineAngle, pass) {
            const sideLength = Math.sqrt(Math.pow(box[1][0] - box[0][0], 2) + Math.pow((box[1][1] - box[0][1]), 2));
            let i;
            const { slices } = pass;
            let result = null;
            let dir;
            let extension;
            const xdir = Math.sin(lineAngle);
            const ydir = Math.cos(lineAngle);

            for (i = 1; i < slices && result === null; i++) {
                // move line perpendicular to angle
                // eslint-disable-next-line no-mixed-operators
                dir = sideLength / slices * i * (i % 2 === 0 ? -1 : 1);
                extension = {
                    y: dir * xdir,
                    x: dir * ydir,
                };
                /* eslint-disable no-param-reassign */
                line[0].y += extension.x;
                line[0].x -= extension.y;
                line[1].y += extension.x;
                line[1].x -= extension.y;
                /* eslint-enable no-param-reassign */

                result = tryDecode(line, pass);
            }
            return result;
        }

        function getLineLength(line) {
            return Math.sqrt(
                Math.pow(Math.abs(line[1].y - line[0].y), 2)
                + Math.pow(Math.abs(line[1].x - line[0].x), 2),
            );
        }

        /**
         * Decodes from a full image using readers that support image-based decoding.
         * Readers are tried in order (as specified in config.readers).
         * @param {Object} imageWrapper The image to decode
         * @returns {Object|null} Decoded result or null
         */
        async function decodeFromImage(imageWrapper) {
            let result = null;
            // Iterate readers in order - first successful decode wins
            for (const reader of _barcodeReaders) {
                if (reader.decodeImage) {
                    result = await reader.decodeImage(imageWrapper);
                    if (result) {
                        break;
                    }
                }
            }
            return result;
        }
        /**
         * With the help of the configured readers (Code128 or EAN) this function tries to detect a
         * valid barcode pattern within the given area.
         * @param {Object} box The area to search in
         * @param {Object} pass Current scan-line pass
         * @returns {Object} the result {codeResult, line, angle, pattern, threshold}
         */
        function decodeFromBoundingBox(box, pass) {
            let line;
            const ctx = _canvas.ctx.overlay;
            let result;

            if (typeof ENV !== 'undefined' && ENV.development) {
                if (config.debug.drawBoundingBox && ctx) {
                    ImageDebug.drawPath(box, { x: 0, y: 1 }, ctx, { color: 'blue', lineWidth: 2 });
                }
            }

            line = getLine(box);
            const lineLength = getLineLength(line);
            const lineAngle = Math.atan2(line[1].y - line[0].y, line[1].x - line[0].x);
            line = getExtendedLine(line, lineAngle, Math.floor(lineLength * pass.extension));
            if (line === null) {
                return null;
            }

            result = tryDecode(line, pass);
            if (result === null) {
                result = tryDecodeBruteForce(box, line, lineAngle, pass);
            }

            if (result === null) {
                return null;
            }

            if (typeof ENV !== 'undefined' && ENV.development && result && config.debug.drawScanline && ctx) {
                ImageDebug.drawPath(line, { x: 'x', y: 'y' }, ctx, { color: 'red', lineWidth: 3 });
            }

            return {
                codeResult: result.codeResult,
                line,
                angle: lineAngle,
                pattern: result.barcodeLine.line,
                threshold: result.barcodeLine.threshold,
            };
        }

        const processors = resolveScanlineProcessors(config.scanlineProcessors);
        const extensions = resolveScanlineExtensions(config.scanlineExtensions);

        function sampleLine(line) {
            return Bresenham.getBarcodeLine(inputImageWrapper, line[0], line[1]);
        }

        // A complete miss visits every line in order. Cache only on retries so
        // first-pass hits cost nothing extra. Readers may reverse the binary row.
        function cachedSampler(samples) {
            let index = 0;
            return (line) => {
                if (index === samples.length) {
                    samples.push(sampleLine(line));
                }
                const { line: grayscale, min, max } = samples[index++];
                return { line: grayscale.slice(), min, max };
            };
        }

        function runPasses(decode) {
            for (const { extension, slices } of extensions) {
                // Different endpoints need fresh grayscale samples.
                const samples = [];
                for (let i = 0; i < processors.length; i++) {
                    const sample = i === 0 || processors.length === 2 ? sampleLine : cachedSampler(samples);
                    const result = decode({ processor: processors[i], sample, extension, slices });
                    if (result) {
                        return result;
                    }
                }
            }
            return null;
        }

        function decodeBoxes(boxes, pass) {
            const barcodes = [];
            for (let i = 0; i < boxes.length; i++) {
                const box = boxes[i];
                const result = decodeFromBoundingBox(box, pass) || {};
                result.box = box;
                if (config.multiple) {
                    barcodes.push(result);
                } else if (result.codeResult) {
                    return result;
                }
            }
            return barcodes.some((item) => item.codeResult) ? { barcodes } : null;
        }

        return {
            decodeFromBoundingBox(box) {
                return runPasses((pass) => decodeFromBoundingBox(box, pass));
            },
            decodeFromBoundingBoxes(boxes) {
                // Finish each pass across all boxes before trying another processor.
                return runPasses((pass) => decodeBoxes(boxes, pass))
                    || { barcodes: config.multiple ? boxes.map((box) => ({ box })) : [] };
            },
            async decodeFromImage(imageWrapperIn) {
                const result = await decodeFromImage(imageWrapperIn);
                return result;
            },
            registerReader(name, reader) {
                if (READERS[name]) {
                    throw new Error('cannot register existing reader', name);
                }
                READERS[name] = reader;
            },
            /** @param {(string | import('../../type-definitions/quagga').QuaggaJSReaderConfig)[]} readers */
            setReaders(readers) {
                validateReaders(readers);
                // eslint-disable-next-line no-param-reassign
                config.readers = readers;
                _barcodeReaders.length = 0;
                initReaders();
            },
        };
    },
};
