# UPC supplements

- [upc-a-26.png](https://www.barcode-us.com/img/magazine_periodical/image_3.png) is the
  Barcode US magazine example with UPC-A `070989106604` and add-on `26`.
- `upc-a-06311.png` is the barcode from a [scan of Batman #63](https://www.hipcomic.com/listing/batman-63-2016-v3-tom-king-constantine-nm/14146874).
  The 190 × 565 pixel region at (75, 2540) in the [full scan](https://img.hipcomic.com/p/401f8ef8b366c5ae522864789de6592e.jpg)
  was rotated 90° clockwise without resizing. The printed UPC-A is `761941341828` with add-on `06311`.
- `upc-a-52495.png` is a generated UPC-A `036000291452` with add-on `52495`
  (GLGLL parity, four pixels per module). It uses the same values as the reader unit test.
- `upc-e-09.png` is the supplied September 2024 magazine sample with UPC-E
  `02725617` and add-on `09`.
- `upc-e-87654.png` comes from Zebra’s [MX101 Customer Side Scanner for the MP7000 Scanner Scale Product Reference Guide](https://www.zebra.com/content/dam/support-dam/en/documentation/unrestricted/guide/product/mx101-prg-en.pdf#page=194),
  PDF page 194 (E-6), “UPC-E with 5-digit Add-on”. The main symbol decodes to
  `04252614`, including the check digit `4` encoded in the bar pattern. The add-on is `87654`.
  To reproduce the crop from the downloaded manual, run the following command in this directory.

  ```sh
  pdftoppm -f 194 -l 194 -singlefile -scale-to 3680 -x 1190 -y 3040 -W 640 -H 360 -png mx101-prg-en.pdf upc-e-87654
  ```
