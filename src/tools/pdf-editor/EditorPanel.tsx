import { AnnotatePanel } from './panel/AnnotatePanel';
import { PanelHead } from './panel/controls';
import { DocumentPanel } from './panel/DocumentPanel';
import { FormPanel } from './panel/FormPanel';
import { ImagePanel } from './panel/ImagePanel';
import type { PanelProps } from './panel/panelProps';
import { ReplacePanel } from './panel/ReplacePanel';
import { TextPanel } from './panel/TextPanel';
import { WhiteoutPanel } from './panel/WhiteoutPanel';

export type { PanelProps } from './panel/panelProps';
export { PANEL_TITLE_ID } from './panel/controls';

/** An object chosen with another tool than its own (a replaced text, a mark of text). */
function SelectionPanel(props: PanelProps): React.JSX.Element {
  const { t, selected } = props;
  return (
    <>
      <PanelHead
        t={t}
        title={t.selectedPanel}
        edit={selected}
        onRemove={props.onRemove}
        onClose={props.onClose}
      />
      <div className="ed-sec">
        <p className="ed-text ed-muted">{t.moveHint}</p>
      </div>
    </>
  );
}

/** The settings panel on the right (mock-up screens 2 to 10): what it shows follows the tool. */
export function EditorPanel(props: PanelProps): React.JSX.Element {
  const { selected, tool } = props;
  if (props.replace !== undefined || tool === 'replace') {
    return <ReplacePanel {...props} />;
  }
  if (selected !== undefined) {
    // Keyed by the object: what a section keeps for itself (a colour choice) starts again.
    switch (selected.kind) {
      case 'text':
        return <TextPanel key={selected.id} {...props} />;
      case 'image':
        return <ImagePanel key={selected.id} {...props} />;
      case 'whiteout':
        return <WhiteoutPanel key={selected.id} {...props} />;
      case 'annotation':
        return tool === 'annotate' || selected.type === 'note' ? (
          <AnnotatePanel {...props} />
        ) : (
          <SelectionPanel {...props} />
        );
      case 'replace':
        return <SelectionPanel {...props} />;
    }
  }
  switch (tool) {
    case 'addText':
      return <TextPanel {...props} />;
    case 'image':
    case 'signature':
      return <ImagePanel {...props} />;
    case 'whiteout':
      return <WhiteoutPanel {...props} />;
    case 'fill':
      return <FormPanel {...props} />;
    case 'annotate':
      return <AnnotatePanel {...props} />;
    case 'select':
      return <DocumentPanel {...props} />;
  }
}
