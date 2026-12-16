import { ToolRegistry } from '../app/registry/ToolRegistry';
import { caseConverter } from './case-converter/definition';
import { characterInspector } from './character-inspector/definition';
import { colorContrast } from './color-contrast/definition';
import { cronHelper } from './cron-helper/definition';
import { csvWorkshop } from './csv-workshop/definition';
import { dataFormats } from './data-formats/definition';
import { dateConverter } from './date-converter/definition';
import { diff } from './diff/definition';
import { encoder } from './encoder/definition';
import { httpStatus } from './http-status/definition';
import { imageOptimizer } from './image-optimizer/definition';
import { imageSymmetry } from './image-symmetry/definition';
import { ipCalculator } from './ip-calculator/definition';
import { jsonWorkshop } from './json-workshop/definition';
import { jwt } from './jwt/definition';
import { hashes } from './hashes/definition';
import { numberBases } from './number-bases/definition';
import { passwords } from './passwords/definition';
import { semver } from './semver/definition';
import { pdfEditor } from './pdf-editor/definition';
import { pdfOrganizer } from './pdf-organizer/definition';
import { pdfRedact } from './pdf-redact/definition';
import { qrCodes } from './qr-codes/definition';
import { regexTester } from './regex-tester/definition';
import { textAnalysis } from './text-analysis/definition';
import { textCleaner } from './text-cleaner/definition';
import { timeZones } from './time-zones/definition';
import { typeConverter } from './type-converter/definition';
import { uniqueIds } from './unique-ids/definition';
import { unitConverter } from './unit-converter/definition';
import { urlWorkshop } from './url-workshop/definition';

/** Every tool of the site. A new tool is one more definition here. */
export const toolRegistry = new ToolRegistry([
  pdfOrganizer,
  pdfEditor,
  pdfRedact,
  qrCodes,
  imageOptimizer,
  imageSymmetry,
  jsonWorkshop,
  typeConverter,
  dataFormats,
  dateConverter,
  unitConverter,
  passwords,
  encoder,
  csvWorkshop,
  uniqueIds,
  jwt,
  hashes,
  caseConverter,
  semver,
  diff,
  numberBases,
  regexTester,
  urlWorkshop,
  ipCalculator,
  characterInspector,
  colorContrast,
  cronHelper,
  httpStatus,
  timeZones,
  textAnalysis,
  textCleaner,
]);
