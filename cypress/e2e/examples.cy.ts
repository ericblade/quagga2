// E2E tests for example pages
describe('Example Pages E2E', () => {
    describe('file_input.html', () => {
        const processors = 'select[name="decoder_scanline-processors"]';
        const extensions = 'select[name="decoder_scanline-extensions"]';
        const fixture = 'test/fixtures/code_128/image-015.png';

        beforeEach(() => {
            cy.visit('http://localhost:8080/file_input.html');
        });

        it('opts into locator refinement and disables it again on Rerun', () => {
            cy.window().then((win: any) => {
                cy.stub(win.Quagga, 'decodeSingle').as('decode');
            });
            const toggle = 'input[name="locator_refine-on-miss"]';
            cy.get(toggle).should('not.be.checked').check();
            cy.get('input[type=file]').selectFile(fixture);
            cy.get('@decode').its('lastCall.args.0.locator.refineOnMiss').should('eq', true);
            cy.get(toggle).uncheck();
            cy.contains('button', 'Rerun').click();
            cy.get('@decode').its('lastCall.args.0.locator.refineOnMiss').should('eq', false);
        });

        it('uses the selected presets on upload and replaces or removes them on Rerun', () => {
            cy.window().then((win: any) => {
                cy.stub(win.Quagga, 'decodeSingle').as('decode');
            });
            cy.get(processors).select('all');
            cy.get(extensions).select('dense');
            cy.get('input[type=file]').selectFile(fixture);
            cy.get('@decode').then((decode: any) => {
                const decoder = decode.lastCall.args[0].decoder;
                expect(decoder.scanlineProcessors).to.deep.equal(['adaptive', 'midpoint', 'otsu']);
                expect(decoder.scanlineExtensions).to.deep.equal(
                    [0.10, 0.35, 0.40].map(extension => ({ extension, slices: 16 })),
                );
            });

            cy.get(processors).select('none');
            cy.get(extensions).select('single');
            cy.contains('button', 'Rerun').click();
            cy.get('@decode').should('have.been.calledTwice').then((decode: any) => {
                const decoder = decode.lastCall.args[0].decoder;
                expect(decoder.scanlineProcessors).to.deep.equal([]);
                expect(decoder.scanlineExtensions).to.deep.equal([0.10]);
            });

            cy.get(processors).select('default');
            cy.get(extensions).select('default');
            cy.contains('button', 'Rerun').click();
            cy.get('@decode').should('have.been.calledThrice').then((decode: any) => {
                const decoder = decode.lastCall.args[0].decoder;
                expect(decoder).not.to.have.property('scanlineProcessors');
                expect(decoder).not.to.have.property('scanlineExtensions');
            });
        });

        it('decodes a local image using the midpoint factory preset', () => {
            // This horizontal barcode fits inside the demo's center scan area.
            cy.get('input[name="locate"]').uncheck();
            cy.get(processors).select('unshifted');
            cy.get(extensions).select('sparse');
            cy.get('input[type=file]').selectFile(fixture);
            cy.get('#result_strip .code').should('have.text', 'München');
        });
    });

    describe('live_w_locator.html', () => {
        beforeEach(() => {
            cy.visit('http://localhost:8080/live_w_locator.html');
            cy.get('.reader-config-group', { timeout: 10000 }).should('not.be.disabled');
        });

        afterEach(() => {
            cy.window().then((win: any) => {
                if (win.Quagga && win.Quagga.stop) {
                    const stopPromise = win.Quagga.stop();
                    if (stopPromise && typeof stopPromise.then === 'function') {
                        return cy.wrap(stopPromise);
                    }
                }
            });
        });

        after(() => {
            cy.window().then((win: any) => {
                if (win.Quagga && win.Quagga.stop) {
                    const stopPromise = win.Quagga.stop();
                    if (stopPromise && typeof stopPromise.then === 'function') {
                        return cy.wrap(stopPromise);
                    }
                }
            });
        });

        it('should load the page successfully', () => {
            cy.contains('h1', 'QuaggaJS').should('be.visible');
        });

        it('should have a camera dropdown', () => {
            cy.get('select#deviceSelection').should('exist');
        });

        it('should have a locate checkbox', () => {
            cy.get('input[name="locate"]').should('exist');
        });

        it('should have canvas elements', () => {
            // Canvas is created by Quagga inside #interactive div
            cy.get('#interactive').should('exist');
        });

        it('should have Quagga available on window', () => {
            cy.window().its('Quagga').should('exist');
        });

        it('passes the refinement setting when restarting the camera', () => {
            cy.window().then((win: any) => {
                cy.spy(win.Quagga, 'init').as('initCamera');
            });
            cy.get('input[name="locator_refine-on-miss"]').should('not.be.checked').check();
            cy.get('@initCamera').its('lastCall.args.0.locator.refineOnMiss').should('eq', true);
        });

        it('should toggle locate checkbox', () => {
            cy.get('input[name="locate"]').uncheck().should('not.be.checked');
            cy.get('input[name="locate"]').check().should('be.checked');
        });

        it('applies rapid changes to both scan-line presets and the frequency together', () => {
            cy.window().then((win: any) => {
                cy.spy(win.Quagga, 'init').as('restart');
                // Change all three controls before the debounced restart.
                for (const [name, value] of [
                    ['decoder_scanline-processors', 'adaptive'],
                    ['decoder_scanline-extensions', 'single'],
                    ['frequency', '5'],
                ]) {
                    const control = win.document.querySelector(`[name="${name}"]`);
                    control.value = value;
                    control.dispatchEvent(new win.Event('change', { bubbles: true }));
                }
            });
            cy.get('@restart').should('have.been.calledOnce').then((spy: any) => {
                const config = spy.firstCall.args[0];
                expect(config.decoder.scanlineProcessors).to.deep.equal(['adaptive']);
                expect(config.decoder.scanlineExtensions).to.deep.equal([0.1]);
                expect(config.frequency).to.equal(5);
            });
            cy.get('#scan-stats', { timeout: 10000 }).should('contain', 'limit 5');
        });

        it('should populate camera dropdown with devices', () => {
            // Wait for devices to be enumerated and dropdown populated
            cy.get('select#deviceSelection option', { timeout: 10000 })
                .should('have.length.at.least', 1);
        });


        it('provides scanning area box when locate=false', () => {
            // Wait for Quagga to be initialized and processing frames before toggling locate
            cy.window().then((win: any) => {
                expect(win.Quagga).to.exist;
                return new Cypress.Promise((resolve) => {
                    const timeout = setTimeout(() => resolve(null), 1500);
                    win.Quagga.onProcessed(() => {
                        clearTimeout(timeout);
                        resolve(null);
                    });
                });
            });

            // Now toggle locate off and wait for reinit
            cy.get('input[name="locate"]').uncheck().should('not.be.checked').trigger('change');
            cy.wait(400); // Allow time for debounced reinit (250ms) + init completion

            cy.window().then((win: any) => {
                expect(win.Quagga).to.exist;
                expect(win.Quagga.onProcessed).to.be.a('function');

                const p = new Cypress.Promise((resolve) => {
                    const timeout = setTimeout(() => resolve(null), 2000);

                    win.Quagga.onProcessed(function (result: any) {
                        if (result && (result.box || (result.boxes && result.boxes.length > 0))) {
                            clearTimeout(timeout);
                            resolve(result);
                        }
                    });
                });
                return cy.wrap(p, { timeout: 3000 });
            }).then((result: any) => {
                expect(result, 'Should receive result with box or boxes').to.exist;
                // When locate=false, should have either result.box or result.boxes
                const hasBox = result.box && Array.isArray(result.box) && result.box.length === 4;
                const hasBoxes = result.boxes && Array.isArray(result.boxes) && result.boxes.length > 0;
                expect(hasBox || hasBoxes, 'Should have either result.box or result.boxes with scanning area').to.be.true;
            });
        });

        it('continues processing frames after resolution change', () => {
            // Select a different resolution option dynamically (choose last option if available)
            cy.contains('label', 'Resolution (width)')
              .find('select[name="input-stream_constraints"]').then($sel => {
                  const current = ($sel[0] as HTMLSelectElement).value;
                  const options = Array.from(($sel[0] as HTMLSelectElement).options).map(o => o.value);
                  const alt = options.reverse().find(v => v !== current) || current;
                  cy.wrap($sel).select(alt);
              });
            // Verify frames continue after resolution change
            cy.window().then((win: any) => {
                expect(win.Quagga).to.exist;
                expect(win.Quagga.onProcessed).to.be.a('function');
                let count = 0;
                const p = new Cypress.Promise((resolve) => {
                    const timeout = setTimeout(() => resolve(null), 3000);
                    win.Quagga.onProcessed(() => {
                        count++;
                        if (count >= 3) {
                            clearTimeout(timeout);
                            resolve(null);
                        }
                    });
                });
                return cy.wrap(p, { timeout: 3500 }).then(() => {
                    expect(count).to.be.greaterThan(0);
                });
            });
        });

        it('continues processing frames after patch size change', () => {
            cy.contains('label', 'Patch-Size')
              .find('select[name="locator_patch-size"]').select('large');
            cy.window().then((win: any) => {
                expect(win.Quagga).to.exist;
                expect(win.Quagga.onProcessed).to.be.a('function');
                let count = 0;
                const p = new Cypress.Promise((resolve) => {
                    win.Quagga.onProcessed(() => { count++; if (count >= 3) resolve(null); });
                });
                return cy.wrap(p, { timeout: 3000 }).then(() => {
                    expect(count).to.be.greaterThan(0);
                });
            });
        });

        it('uses the active camera range and Quagga torch controls', () => {
            cy.window().then((win: any) => {
                const camera = win.Quagga.CameraAccess;
                const track = win.MediaStreamTrack.prototype;
                cy.stub(track, 'getCapabilities').returns({
                    zoom: { min: 1, max: 4, step: 0.25 },
                    torch: [true, false],
                });
                const settings = { ...camera.getActiveTrack().getSettings(), zoom: 1.5, torch: false };
                cy.stub(track, 'getSettings').returns(settings);
                cy.stub(track, 'applyConstraints').callsFake(async (constraints: any) => {
                    Object.assign(settings, constraints.advanced[0]);
                }).as('applyCamera');
                cy.spy(camera, 'setZoom').as('setZoom');
                cy.spy(camera, 'enableTorch').as('enableTorch');
                cy.spy(camera, 'disableTorch').as('disableTorch');
            });
            cy.get('input[name="locate"]').uncheck();
            const slider = 'input[name="settings_zoom"]';
            cy.get(slider).should('be.visible').and('have.value', '1.5');
            cy.get(slider).should('have.attr', 'step', '0.25');
            cy.get(slider).invoke('val', '2.25').trigger('change');
            cy.get('@setZoom').should('have.been.calledWith', 2.25);
            cy.get('@applyCamera').should('have.been.calledWith', { advanced: [{ zoom: 2.25 }] });
            cy.get('input[name="settings_torch"]').check();
            cy.get('@enableTorch').should('have.been.calledOnce');
            cy.get('input[name="settings_torch"]').uncheck();
            cy.get('@disableTorch').should('have.been.calledOnce');
        });

        it('hides zoom and torch controls when unsupported', () => {
            cy.window().then((win: any) => {
                cy.stub(win.MediaStreamTrack.prototype, 'getCapabilities').returns({}).as('capabilities');
            });
            // Reopen the camera with neither capability advertised.
            cy.get('input[name="locate"]').uncheck();
            cy.get('@capabilities').should('have.been.called');
            cy.get('label:has(input[name="settings_zoom"])').should('have.css', 'display', 'none');
            cy.get('label:has(input[name="settings_torch"])').should('have.css', 'display', 'none');
        });
    });
});
