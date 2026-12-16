import { Eraser, Loader2, Pencil, ScanText, SquarePen, Trash2 } from "lucide-react";

export type Tool = "edit" | "delete" | "draw" | "erase" | "ocr" | null;

type ToolbarProperties = {
  activeTool: Tool;
  onToolChange: (tool: Tool) => void;
  canExtractText: boolean;
  onExtractText: () => void;
  isExtracting: boolean;
};

export function WorkspaceToolbar(props: ToolbarProperties) {
  return (
    <section className="editing-toolbar" aria-label="Editing tools">
      {/* all these buttons are mode toggles, meaning */}
      {/* you click on the tool first, then on board */}
      <button
        type="button"
        className={props.activeTool === "edit" ? "active" : ""}
        onClick={() =>
          props.onToolChange(props.activeTool === "edit" ? null : "edit")
        }
        aria-label="Edit pin"
        aria-pressed={props.activeTool === "edit"}
        title="Edit pin"
      >
        <SquarePen size={22} />
      </button>

      <button
        type="button"
        className={props.activeTool === "delete" ? "active" : ""}
        onClick={() =>
          props.onToolChange(props.activeTool === "delete" ? null : "delete")
        }
        aria-label="Delete pin"
        aria-pressed={props.activeTool === "delete"}
        title="Delete pin"
      >
        <Trash2 size={22} />
      </button>

      <button
        type="button"
        className={props.activeTool === "draw" ? "active" : ""}
        onClick={() =>
          props.onToolChange(props.activeTool === "draw" ? null : "draw")
        }
        aria-label="Draw mark-ups"
        aria-pressed={props.activeTool === "draw"}
        title="Draw mark-ups"
      >
        <Pencil size={22} />
      </button>

      <button
        type="button"
        className={props.activeTool === "erase" ? "active" : ""}
        onClick={() =>
          props.onToolChange(props.activeTool === "erase" ? null : "erase")
        }
        aria-label="Erase mark-ups"
        aria-pressed={props.activeTool === "erase"}
        title="Erase mark-ups"
      >
        <Eraser size={22} />
      </button>

      <button
        type="button"
        className={props.activeTool === "ocr" ? "active" : ""}
        onClick={() =>
          props.onToolChange(props.activeTool === "ocr" ? null : "ocr")
        }
        aria-label={props.isExtracting ? "Extracting text..." : "Extract text (OCR)"}
        aria-pressed={props.activeTool === "ocr"}
        title={props.isExtracting ? "Extracting text..." : "Extract text (OCR)"}
        disabled={props.isExtracting}
      >
        {props.isExtracting ? (
          <Loader2 size={22} className="toolbar-spin" />
        ) : (
          <ScanText size={22} />
        )}
      </button>
    </section>
  );
}