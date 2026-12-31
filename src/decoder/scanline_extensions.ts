import { configurationError } from '../quagga/Exception';
import type { QuaggaJSScanlineExtension } from '../../type-definitions/quagga';

const defaultExtensions = [0.10, 0.35, 0.40];

export default function resolveScanlineExtensions(entries: QuaggaJSScanlineExtension[] = defaultExtensions) {
    if (!Array.isArray(entries) || !entries.length) {
        throw configurationError('decoder.scanlineExtensions must be a non-empty array');
    }
    return Array.from(entries, (entry, index) => {
        if (entry === null || entry === undefined) {
            throw configurationError(`Invalid decoder.scanlineExtensions[${index}]`);
        }
        const options = typeof entry === 'number' ? { extension: entry } : entry;
        const { extension, slices = index === 0 ? 16 : 8 } = options;
        if (!Number.isFinite(extension) || extension < 0 || extension > 1) {
            throw configurationError(`decoder.scanlineExtensions[${index}] requires an extension between 0 and 1`);
        }
        if (!Number.isSafeInteger(slices) || slices < 1) {
            throw configurationError(`decoder.scanlineExtensions[${index}].slices must be a positive integer`);
        }
        return { extension, slices };
    });
}
