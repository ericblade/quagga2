# Control the camera torch and zoom

Open the [Live Camera Example](../examples/live_w_locator.html) on your phone,
allow camera access and choose a rear camera. Try **Torch** in dim light or
**Zoom** when a barcode is too small in the preview. If the light reflects
off a glossy label, turn it off or tilt the camera slightly.

The example only shows controls the selected camera reports as adjustable.
Switching cameras can change the available controls. These settings apply to
a live camera stream. They cannot change a photo loaded in the file input example.

## Check the active camera

Run this code after `Quagga.init` succeeds with a live stream. Call it again
after switching cameras or restarting the scanner. The new track can have
different capabilities and settings.

```js
const camera = Quagga.CameraAccess;
console.log('Can toggle torch', camera.hasTorch());
console.log('Can adjust zoom', camera.hasZoom());
console.log('Current torch state', camera.getTorch());
console.log('Current zoom', camera.getZoom());
```

Use `hasTorch()` and `hasZoom()` to decide which controls to offer.
The getters report the camera's current settings. For example, `getTorch()`
returns `false` when the light is off and `null` when its state is unknown.
A camera can report a fixed zoom level even if `hasZoom()` is false.

## Turn the torch on and off

The torch provides continuous light while the camera is open. Quagga exposes
two methods for it. For example, call `setTorch(true)` when the user enables
the light and `setTorch(false)` when they turn it off.

```js
async function setTorch(enabled) {
  const camera = Quagga.CameraAccess;
  if (!camera.hasTorch()) return;

  try {
    if (enabled) {
      await camera.enableTorch();
    } else {
      await camera.disableTorch();
    }
    return camera.getTorch();
  } catch (error) {
    console.warn('Could not change the torch', error);
  }
}
```

To turn the light off explicitly when closing the scanner, call
`await setTorch(false)` before `await Quagga.stop()`. The wrappers do
nothing if there is no active track. A browser can also ignore an optional
constraint, so a resolved promise alone does not confirm that the light changed.

## Set zoom with a slider

Use `getZoomRange()` to set the slider's minimum, maximum and step.
It returns `null` when the camera has no adjustable range, so the slider
can use that single check. Use the camera's own units for `setZoom()`.
For example, one camera might report a range from 1 to 4 and another
from 100 to 400.

```html
<label id="zoom-control" hidden>
  Zoom <input id="zoom" type="range">
</label>
```

```js
function configureZoom() {
  const label = document.querySelector('#zoom-control');
  const slider = document.querySelector('#zoom');
  label.hidden = true;
  const camera = Quagga.CameraAccess;
  const range = camera.getZoomRange();
  if (!range) return;

  slider.min = range.min;
  slider.max = range.max;
  slider.step = range.step > 0 ? range.step : 'any';
  slider.value = camera.getZoom() ?? range.min;
  label.hidden = false;

  slider.onchange = async () => {
    try {
      await camera.setZoom(slider.valueAsNumber);
    } catch (error) {
      console.warn('Could not change zoom', error);
    }
    slider.value = camera.getZoom() ?? slider.value;
  };
}
```

Call `configureZoom()` each time a camera starts. If your application also
sets other track constraints, remember that [applying new constraints replaces
the previous request](https://developer.mozilla.org/en-US/docs/Web/API/MediaStreamTrack/applyConstraints).
Read back the settings you depend on after changing a control.

## Browser and device support

| Platform | What to expect |
| --- | --- |
| Chrome on Android | [Chrome documents both controls](https://developer.chrome.com/blog/imagecapture/). The rear camera is a good place to try the torch. Individual lenses can have different zoom ranges. |
| Safari on iOS | Torch control has worked on some iPhones. [WebKit tracked stale torch readings](https://bugs.webkit.org/show_bug.cgi?id=280970) and [Safari 18.4 included a fix](https://developer.apple.com/documentation/safari-release-notes/safari-18_4-release-notes). Check zoom separately. |
| Firefox on Android | [Issue #397](https://github.com/ericblade/quagga2/issues/397) reports a device where the torch did not work. Check both capabilities on the target device. |
| Desktop browsers | A camera may support zoom without having a light. Check the selected camera, especially after switching webcams. |

For the underlying methods, see the [CameraAccess reference](../reference/camera-access.md)
and the [camera capability definitions](https://www.w3.org/TR/image-capture/).
