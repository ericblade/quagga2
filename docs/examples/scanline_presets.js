/* Shared by the file input and live camera examples. */
var ScanlinePresets = (function() {
    function extensions(slices) {
        return [0.10, 0.35, 0.40].map(function(extension) {
            return { extension: extension, slices: slices };
        });
    }

    var presets = {
        scanlineProcessors: {
            default: { label: 'Adaptive → midpoint (default)' },
            adaptive: { label: 'Adaptive only', value: ['adaptive'] },
            midpoint: { label: 'Midpoint (6 offsets)', value: ['midpoint'] },
            unshifted: { label: 'Midpoint (offset 0 only)', value: [Quagga.ScanlineProcessors.midpoint(0)] },
            reverse: { label: 'Midpoint → adaptive', value: ['midpoint', 'adaptive'] },
            otsu: { label: 'Otsu only', value: ['otsu'] },
            all: { label: 'Adaptive → midpoint → Otsu', value: ['adaptive', 'midpoint', 'otsu'] },
            none: { label: 'Skip scan-line decoding', value: [] }
        },
        scanlineExtensions: {
            default: { label: '10%, 35%, 40% (16/8/8)' },
            dense: { label: '10%, 35%, 40% (16/16/16)', value: extensions(16) },
            sparse: { label: '10%, 35%, 40% (8/8/8)', value: extensions(8) },
            single: { label: '10% only (16 lines)', value: [0.10] }
        }
    };

    function populate(name, options) {
        var select = document.querySelector('select[name="' + name + '"]');
        Object.keys(options).forEach(function(key) {
            select.add(new Option(options[key].label, key, key === 'default', key === 'default'));
        });
    }

    populate('decoder_scanline-processors', presets.scanlineProcessors);
    populate('decoder_scanline-extensions', presets.scanlineExtensions);

    function set(decoder, path, selection) {
        var key = path.split('.')[1];
        var value = presets[key][selection].value;
        // Replace the entire list. Removing the override restores Quagga's defaults.
        if (value === undefined) {
            delete decoder[key];
        } else {
            decoder[key] = value;
        }
    }

    return { set: set };
}());
