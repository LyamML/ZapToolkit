import {
  PDFArray,
  PDFDict,
  PDFName,
  PDFString,
  PDFHexString,
  type PDFContext,
  type PDFObject,
  type PDFPage,
} from '@cantoo/pdf-lib';

import { intersects, rectFrom, type Rect } from '../content/Geometry';
import { arrayAt, dictAt, numbersOf, resolve } from '../pdfObjects';

/** Keys an emptied annotation keeps, so what still points to it reads a valid stub. */
const STUB_KEYS = new Set(['Type', 'Subtype', 'Rect', 'P', 'F']);

/** Keys of a field that hold its value or what draws it. */
const VALUE_KEYS = ['V', 'DV', 'AP', 'AS', 'RV'];

function rectOf(context: PDFContext, dict: PDFDict): Rect | undefined {
  const [x0, y0, x1, y1] = numbersOf(context, arrayAt(context, dict, 'Rect'));
  if (x0 === undefined || y0 === undefined || x1 === undefined || y1 === undefined) {
    return undefined;
  }
  return rectFrom(Math.min(x0, x1), Math.min(y0, y1), Math.max(x0, x1), Math.max(y0, y1));
}

function textOf(value: PDFObject | undefined): string {
  return value instanceof PDFString || value instanceof PDFHexString ? value.decodeText() : '';
}

/** Empties an annotation in place: whatever still refers to it finds nothing to read. */
function empty(dict: PDFDict): void {
  for (const key of dict.keys()) {
    if (!STUB_KEYS.has(key.decodeText())) {
      dict.delete(key);
    }
  }
}

/** The field a widget belongs to: the widget itself when it carries the field keys. */
function fieldOf(context: PDFContext, widget: PDFDict): PDFDict {
  if (widget.has(PDFName.of('T')) || widget.has(PDFName.of('FT'))) {
    return widget;
  }
  const parent = resolve(context, widget.get(PDFName.of('Parent')));
  return parent instanceof PDFDict ? parent : widget;
}

/** Full name of a field (`parent.child`), as `PDFForm` gives it. */
function fullName(context: PDFContext, field: PDFDict): string {
  const parts: string[] = [];
  const seen = new Set<PDFDict>();
  for (let node: PDFDict | undefined = field; node !== undefined && !seen.has(node);) {
    seen.add(node);
    const part = textOf(resolve(context, node.get(PDFName.of('T'))));
    if (part !== '') {
      parts.unshift(part);
    }
    node = dictAt(context, node, 'Parent');
  }
  return parts.join('.');
}

/** Removes `target` from an array of references or dictionaries; true when it was there. */
function removeFrom(context: PDFContext, array: PDFArray | undefined, target: PDFDict): boolean {
  if (array === undefined) {
    return false;
  }
  for (let index = array.size() - 1; index >= 0; index -= 1) {
    if (resolve(context, array.get(index)) === target) {
      array.remove(index);
      return true;
    }
  }
  return false;
}

/**
 * Takes out the annotations under whiteout zones (spec A9): a comment, a stamp or a filled
 * field drawn above the white box would show again, and its text would stay in the file.
 * A form widget leaves its field, and the field loses its value and the appearance of its
 * other widgets. Returns the full names of the fields emptied, so no value is written back.
 */
export function eraseAnnotations(
  context: PDFContext,
  page: PDFPage,
  acroForm: PDFDict | undefined,
  zones: readonly Rect[],
): Set<string> {
  const emptied = new Set<string>();
  const annots = resolve(context, page.node.get(PDFName.of('Annots')));
  if (!(annots instanceof PDFArray) || zones.length === 0) {
    return emptied;
  }
  const removed = new Set<PDFDict>();
  for (const item of annots.asArray()) {
    const dict = resolve(context, item);
    const rect = dict instanceof PDFDict ? rectOf(context, dict) : undefined;
    if (
      dict instanceof PDFDict &&
      rect !== undefined &&
      zones.some((zone) => intersects(zone, rect))
    ) {
      removed.add(dict);
      const popup = dictAt(context, dict, 'Popup');
      if (popup !== undefined) {
        removed.add(popup);
      }
    }
  }
  // A popup whose parent leaves goes with it.
  for (const item of annots.asArray()) {
    const dict = resolve(context, item);
    const parent = dict instanceof PDFDict ? dictAt(context, dict, 'Parent') : undefined;
    if (dict instanceof PDFDict && parent !== undefined && removed.has(parent)) {
      removed.add(dict);
    }
  }
  for (const dict of removed) {
    removeFrom(context, annots, dict);
    const subtype = resolve(context, dict.get(PDFName.of('Subtype')));
    if (subtype instanceof PDFName && subtype.decodeText() === 'Widget') {
      const field = fieldOf(context, dict);
      emptied.add(fullName(context, field));
      clearField(context, field, dict, acroForm);
    }
    empty(dict);
  }
  return emptied;
}

function clearField(
  context: PDFContext,
  field: PDFDict,
  widget: PDFDict,
  acroForm: PDFDict | undefined,
): void {
  for (const key of VALUE_KEYS) {
    field.delete(PDFName.of(key));
  }
  const kids = arrayAt(context, field, 'Kids');
  if (field !== widget) {
    removeFrom(context, kids, widget);
  }
  for (const kid of kids?.asArray() ?? []) {
    const other = resolve(context, kid);
    if (other instanceof PDFDict) {
      other.delete(PDFName.of('AP'));
      other.delete(PDFName.of('AS'));
    }
  }
  if (field === widget || (kids?.size() ?? 0) === 0) {
    // No widget left: the field leaves the form.
    const parent = dictAt(context, field, 'Parent');
    const owner =
      parent === undefined
        ? acroForm === undefined
          ? undefined
          : arrayAt(context, acroForm, 'Fields')
        : arrayAt(context, parent, 'Kids');
    removeFrom(context, owner, field);
    if (field !== widget) {
      empty(field);
    }
  }
}
