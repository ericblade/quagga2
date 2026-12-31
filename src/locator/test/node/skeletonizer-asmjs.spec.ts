import { expect } from 'chai';
import { describe, it } from 'mocha';
import sinon from 'sinon';
import Skeletonizer from '../../skeletonizer';

describe('Skeletonizer (Node.js-only)', () => {
    describe('asm.js Validation', () => {
        it('should not emit "Invalid asm.js" warning to stderr', async () => {
            const warnings: string[] = [];
            const warningListener = (warning: Error) => {
                warnings.push(warning.message);
            };
            let stderrOutput = '';
            const writeStub = sinon.stub(process.stderr, 'write').callsFake((chunk: string | Uint8Array) => {
                stderrOutput += chunk.toString();
                return true;
            });

            try {
                process.on('warning', warningListener);
                // Use the same minimum heap size as the locator.
                Skeletonizer({ Math, Uint8Array }, { size: 8 }, new ArrayBuffer(64 * 1024));

                // V8 can report validation warnings asynchronously.
                await new Promise<void>((resolve) => {
                    setTimeout(resolve, 50);
                });
            } finally {
                process.removeListener('warning', warningListener);
                writeStub.restore();
            }

            const allOutput = stderrOutput + warnings.join('\n');
            expect(allOutput).to.not.include('Invalid asm.js');
            expect(allOutput).to.not.include('asm.js type error');
            expect(allOutput).to.not.include('Linking failure in asm.js');
            expect(allOutput).to.not.include('Invalid heap size');
        });
    });
});
