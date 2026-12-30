/*
 * typedefs.js
 * Normalizes browser-specific prefixes and provide some basic polyfills
 */

if (typeof window !== 'undefined') {
    if (!window.requestAnimationFrame) {
        window.requestAnimationFrame = (function () {
            return window.webkitRequestAnimationFrame
                || window.mozRequestAnimationFrame
                || window.oRequestAnimationFrame
                || window.msRequestAnimationFrame
                || function (/* function FrameRequestCallback */ callback) {
                    window.setTimeout(callback, 1000 / 60);
                };
        }());
    }
}

if (typeof Math.imul !== 'function') {
    /* eslint-disable no-bitwise */
    Math.imul = function (a, b) {
        const ah = (a >>> 16) & 0xffff;
        const al = a & 0xffff;
        const bh = (b >>> 16) & 0xffff;
        const bl = b & 0xffff;
        // the shift by 0 fixes the sign on the high part
        // the final |0 converts the unsigned value into a signed value
        return ((al * bl) + (((ah * bl + al * bh) << 16) >>> 0) | 0);
    };
    /* eslint-enable no-bitwise */
}

if (typeof Object.assign !== 'function') {
    // .length of function is 2
    Object.assign = function (target) {
        'use strict';

        if (target === null) { // TypeError if undefined or null
            // eslint-disable-next-line no-restricted-syntax -- Match native Object.assign on older browsers.
            throw new TypeError('Cannot convert undefined or null to object');
        }

        const to = Object(target);

        for (let index = 1; index < arguments.length; index++) {
            // eslint-disable-next-line prefer-rest-params
            const nextSource = arguments[index];

            if (nextSource !== null) { // Skip over if undefined or null
                // eslint-disable-next-line no-restricted-syntax
                for (const nextKey in nextSource) {
                    // Avoid bugs when hasOwnProperty is shadowed
                    if (Object.prototype.hasOwnProperty.call(nextSource, nextKey)) {
                        to[nextKey] = nextSource[nextKey];
                    }
                }
            }
        }
        return to;
    };
}
