import { FileHandoff, toolPathFor } from './FileHandoff';

function file(name: string, type = ''): File {
  return new File(['x'], name, { type });
}

describe('FileHandoff', () => {
  it('hands the files over once', () => {
    const handoff = new FileHandoff();
    const files = [file('a.pdf')];

    handoff.offer(files);

    expect(handoff.take()).toEqual(files);
    expect(handoff.take()).toEqual([]);
  });

  it('has nothing to give at first', () => {
    expect(new FileHandoff().take()).toEqual([]);
  });
});

describe('toolPathFor', () => {
  it('sends PDF files to the PDF organiser', () => {
    expect(toolPathFor([file('a.pdf', 'application/pdf'), file('B.PDF')])).toBe('/pdf/organize');
  });

  it('sends images to the image optimizer (D-050 § 3)', () => {
    expect(
      toolPathFor([file('photo.jpg', 'image/jpeg'), file('logo.SVG'), file('scan.heic')]),
    ).toBe('/images/optimize');
  });

  it('has no tool yet for other files', () => {
    expect(toolPathFor([file('notes.docx')])).toBeUndefined();
  });

  it('sends data files to the data formats tool (D-065 § 6)', () => {
    expect(toolPathFor([file('a.CSV'), file('b.yml'), file('c.toml'), file('d.xml')])).toBe(
      '/data/convert',
    );
    expect(toolPathFor([file('b.yml')])).toBe('/data/convert');
    expect(toolPathFor([file('a.csv'), file('b.json')])).toBeUndefined();
  });

  it('sends tables to the CSV workshop', () => {
    expect(toolPathFor([file('a.CSV')])).toBe('/data/csv');
    expect(toolPathFor([file('a.tsv', 'text/tab-separated-values'), file('b.csv')])).toBe(
      '/data/csv',
    );
  });

  it('sends JSON files to the JSON workshop (D-053 § 6)', () => {
    expect(toolPathFor([file('data.JSON'), file('api', 'application/json')])).toBe('/data/json');
  });

  it('has no tool for a mix of images and PDF files', () => {
    expect(toolPathFor([file('a.pdf'), file('b.png', 'image/png')])).toBeUndefined();
  });

  it('has no tool for a mix of PDF and other files', () => {
    expect(toolPathFor([file('a.pdf'), file('b.csv', 'text/csv')])).toBeUndefined();
  });

  it('has no tool when there is no file', () => {
    expect(toolPathFor([])).toBeUndefined();
  });
});
