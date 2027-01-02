window.ENV = { development: true, production: false, node: false };

import '../../src/analytics/test/result_collector.spec.ts';
import '../../src/common/test/array_helper.spec.ts';
import '../../src/common/test/area_overlay.spec.ts';
import '../../src/common/test/axial_mean.spec.ts';
import '../../src/common/test/cluster.spec.js';
import '../../src/common/test/cv_utils.spec.js';
import '../../src/common/test/events.spec.ts';
import '../../src/decoder/test/adjacent_lines.spec.js';
import '../../src/decoder/test/circular.spec.ts';
import '../../src/decoder/test/clip_scanline.spec.ts';
import '../../src/decoder/test/scanline_processors.spec.ts';
import '../../src/input/test/camera_access.spec.ts';
import '../../src/locator/test/barcode_locator.spec.ts';
import '../../src/locator/test/refine.spec.ts';
import '../../src/locator/test/skeletonizer.spec.ts';
import '../../src/quagga/test/transform.spec.ts';
// Tests for Exception class (toJSON serialization)
import '../../src/quagga/test/Exception.spec.ts';
// Tests for Quagga class (transformResult method)
import '../../src/quagga/test/quagga.spec.ts';
// Tests for drawScannerArea method
import '../../src/quagga/test/drawScannerArea.spec.ts';
import '../../src/common/test/image_wrapper.spec.ts';
import '../../src/reader/test/2of5_positions.spec.ts';
import '../../src/reader/test/codabar_reader.spec.ts';
import '../../src/reader/test/code_128_reader.spec.ts';
import '../../src/reader/test/code_32_reader.spec.ts';
import '../../src/reader/test/code_93_reader.spec.ts';
import '../../src/reader/test/code_39_vin_reader.spec.ts';
import '../../src/reader/test/ean_8_reader.spec.ts';
import '../../src/reader/test/i2of5_reader.spec.ts';
import '../../src/reader/test/upc_e_reader.spec.ts';
import '../../src/reader/test/upc_reader.spec.ts';
import '../../src/reader/test/pharmacode_reader.spec.ts';
// Tests for QuaggaJSStaticInterface (init method)
import '../../src/test/quagga.spec.ts';
