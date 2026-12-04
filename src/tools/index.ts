import { ToolRegistry } from '../app/registry/ToolRegistry';
import { pdfOrganizer } from './pdf-organizer/definition';

/** Every tool of the site. A new tool is one more definition here. */
export const toolRegistry = new ToolRegistry([pdfOrganizer]);
