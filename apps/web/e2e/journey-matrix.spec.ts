import { test } from './fixtures';
import { journeyCoverageMatrix } from './helpers/evidence-matrix';

for (const journey of journeyCoverageMatrix) {
  test(`${journey.label} evidence contract`, async () => {
    test.skip(
      true,
      journey.state === 'covered-elsewhere'
        ? `Executed by ${journey.evidence}`
        : `${journey.state}: ${journey.evidence}`,
    );
  });
}
