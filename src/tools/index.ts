import { ToolRegistry } from '../app/registry/ToolRegistry';
import { imageOptimizer } from './image-optimizer/definition';
import { pdfOrganizer } from './pdf-organizer/definition';
import { qrCodes } from './qr-codes/definition';

/** Every tool of the site. A new tool is one more definition here. */
export const toolRegistry = new ToolRegistry([pdfOrganizer, qrCodes, imageOptimizer]);
