import type { QuaggaErrorCodes, QuaggaError } from '../../type-definitions/quagga';

export const ErrorCode: QuaggaErrorCodes = Object.freeze({
    CAMERA_UNAVAILABLE: -1,
    INVALID_CONFIGURATION: 1000,
    UNKNOWN_READER: 1001,
    DUPLICATE_READER: 1002,
    INVALID_TARGET: 1003,
    MISSING_CALLBACK: 1004,
    NOT_INITIALIZED: 2000,
    INITIALIZATION_ABORTED: 2001,
    UNSUPPORTED_STREAM: 2002,
    MISSING_IMAGE_SOURCE: 3000,
    IMAGE_LOAD_FAILED: 3001,
    IMAGE_DECODE_FAILED: 3002,
    INVALID_IMAGE_DIMENSIONS: 3003,
    CANVAS_UNAVAILABLE: 3004,
    MISSING_DEPENDENCY: 3005,
});

export default class Exception extends Error {
    code?: number;

    constructor(m: string, code?: number) {
        super(m);
        this.code = code;
        Object.setPrototypeOf(this, Exception.prototype);
    }

    /**
     * Custom JSON serialization to ensure error message is included.
     * The Error class's message property is non-enumerable by default,
     * so JSON.stringify would only include {code: -1} without this method.
     * This ensures consumers receive meaningful error information.
     */
    toJSON(): { code?: number; message: string; name: string } {
        return {
            name: this.name,
            message: this.message,
            code: this.code,
        };
    }
}

export function createError(code: QuaggaError['code'], message: string, cause?: unknown): Exception {
    const error = new Exception(message, code);
    if (cause !== undefined) {
        Object.defineProperty(error, 'cause', { value: cause, configurable: true, writable: true });
    }
    return error;
}

// Preserve instanceof TypeError for configuration validation.
export function configurationError(message: string): QuaggaError {
    const error = new TypeError(message);
    // Install the method on the new error so it uses that error as its receiver.
    // eslint-disable-next-line @typescript-eslint/unbound-method
    Object.defineProperty(error, 'toJSON', { value: Exception.prototype.toJSON });
    return Object.assign(error, { code: ErrorCode.INVALID_CONFIGURATION });
}
