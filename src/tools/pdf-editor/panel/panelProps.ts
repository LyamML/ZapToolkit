import type {
  Edit,
  FieldValue,
  FontSelection,
  TextStyle,
  WhiteoutEdit,
} from '../../../engines/pdf/edit/EditPlan';
import type { DocumentSummary, EditorWord } from '../../../engines/pdf/edit/PdfEditorDocument';
import type { EditorToolName } from '../aliases';
import type { AnnotateSettings, ImageInfo, ReplaceDraft } from '../editorTypes';
import type { EditorMessages } from '../messages';
import type { PageFrame } from '../pdfView';

/** What every section of the settings panel is given. */
export interface PanelProps {
  readonly t: EditorMessages;
  readonly summary: DocumentSummary;
  readonly page: number;
  readonly frame: PageFrame;
  readonly tool: EditorToolName;
  readonly selected: Edit | undefined;
  readonly pageEdits: readonly Edit[];
  /** The words of the page in view (an annotation names the line it marks). */
  readonly words: readonly EditorWord[];
  readonly scanned: boolean;
  readonly replace: ReplaceDraft | undefined;
  /** The word clicked cannot be replaced (E6). */
  readonly replaceBlocked: boolean;
  /** The new text runs over the next word of its line (A4). */
  readonly overflows: boolean;
  readonly textStyle: TextStyle;
  readonly annotate: AnnotateSettings;
  readonly fieldValues: Readonly<Record<string, FieldValue>>;
  readonly flatten: boolean;
  readonly imageError: string;
  readonly imageInfo: (bytes: Uint8Array) => ImageInfo | undefined;
  readonly onUpdate: (edit: Edit, merge: boolean) => void;
  readonly onRemove: (id: string) => void;
  readonly onDuplicate: (id: string) => void;
  readonly onReplaceText: (text: string) => void;
  readonly onReplaceScope: (scope: 'word' | 'line') => void;
  readonly onReplaceFont: (font: FontSelection) => void;
  readonly onReplaceConfirm: () => void;
  readonly onReplaceCancel: () => void;
  readonly onUseWhiteout: () => void;
  readonly onAddText: () => void;
  readonly onTextStyle: (style: TextStyle) => void;
  readonly onChooseImage: (file: File) => void;
  readonly onSignature: () => void;
  readonly onAnnotate: (settings: AnnotateSettings) => void;
  readonly onField: (name: string, value: FieldValue) => void;
  readonly onFlatten: (flatten: boolean) => void;
  readonly onClearFields: () => void;
  /** The colour of the page under a whiteout area, read again. */
  readonly onPageBackground: (edit: WhiteoutEdit) => void;
  readonly onClose: () => void;
}
