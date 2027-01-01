# Circular Interleaved 2 of 5

These fixtures exercise the experimental decoder for [#816](https://github.com/ericblade/quagga2/issues/816).

- [technoriver-circular.png](https://www.technoriversoft.com/CircularBarcode.html) is a lossless PNG conversion of TechnoRiver’s [BMP sample](https://www.technoriversoft.com/images/CircularBarcode.bmp). The rings encode `85`.
- [disc-original.jpg](https://imgur.com/a/if-you-do-this-go-yourself-oO9rX) is the [original disc photograph](https://i.imgur.com/XloO9.jpeg). It serves as a negative control.
- `disc-fixture.png` is a synthetic test made from that photograph. The measured radial widths of the TechnoRiver symbol were fitted around the existing hub, retaining the center hole and surrounding artwork. The original label did not encode `85`.

At an input width of 800, the synthetic rings are centered near (413, 315) with an outer radius of about 74 pixels. The full-frame tests use the center of the image, (400, 300).
