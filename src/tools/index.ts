import { ToolRegistry } from '../app/registry/ToolRegistry';
import { imageOptimizer } from './image-optimizer/definition';
import { jsonWorkshop } from './json-workshop/definition';
import { pdfOrganizer } from './pdf-organizer/definition';
import { qrCodes } from './qr-codes/definition';
import { typeConverter } from './type-converter/definition';

/** Every tool of the site. A new tool is one more definition here. */
export const toolRegistry = new ToolRegistry([
  pdfOrganizer,
  qrCodes,
  imageOptimizer,
  jsonWorkshop,
  typeConverter,
]);
