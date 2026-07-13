import { test } from './fixtures';
import { visualCoverageMatrix } from './helpers/evidence-matrix';

for (const screen of visualCoverageMatrix) {
  test(`${screen.label} visual evidence is pending @visual`, async () => {
    test.skip(
      true,
      `${screen.state}: ${screen.reason} Route reserved for evidence: ${screen.path}`,
    );
  });
}
