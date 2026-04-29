import React, { useEffect, useRef } from "react";
import { useFormatCells, saveStateLabel } from "./useFormatCells";

type EditableCellProps = {
  initial: string;
  onCommit: (value: string) => void;
  bold?: boolean;
  fontSize?: string;
  block?: boolean;
  minWidth?: string | number;
};

function EditableCell({
  initial,
  onCommit,
  bold,
  fontSize,
  block,
  minWidth,
}: EditableCellProps) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (ref.current && ref.current.textContent !== initial) {
      ref.current.textContent = initial;
    }
  }, [initial]);
  return (
    <span
      ref={ref}
      contentEditable
      suppressContentEditableWarning
      spellCheck={false}
      onBlur={(e) => {
        const v = (e.currentTarget.textContent ?? "").replace(/\s+$/g, "");
        if (v !== initial) onCommit(v);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          (e.currentTarget as HTMLElement).blur();
        }
      }}
      style={{
        outline: "none",
        display: block ? "block" : "inline-block",
        minWidth: minWidth ?? "1ch",
        minHeight: "1em",
        fontWeight: bold ? 700 : undefined,
        fontSize,
        cursor: "text",
      }}
    />
  );
}

export function MeasurementSheetFormat() {
  const { loaded, saveState, setCell, cell } =
    useFormatCells("measurementCells");

  const E = (
    key: string,
    def = "",
    extra: Omit<EditableCellProps, "initial" | "onCommit"> = {},
  ) => (
    <EditableCell
      initial={cell(key, def)}
      onCommit={(v) => setCell(key, v)}
      {...extra}
    />
  );

  return (
    <div className="w-full bg-muted/20 p-6">
      <div
        className="mb-2 flex items-center justify-end text-[11px] text-muted-foreground"
        style={{ width: "297mm", margin: "0 auto" }}
      >
        <span>{saveStateLabel(loaded, saveState)}</span>
      </div>
      <div
        style={{
          width: "297mm",
          minHeight: "210mm",
          margin: "0 auto",
          background: "white",
          padding: "10mm 12mm",
          boxSizing: "border-box",
          boxShadow: "0 2px 12px rgba(0,0,0,0.15)",
          border: "1px solid #000",
          fontFamily: "'Times New Roman', Times, serif",
          color: "#111",
          fontSize: "11pt",
          lineHeight: 1.3,
        }}
      >
        <div style={{ fontWeight: 700, fontSize: "13pt" }}>
          {E("title", "Measurement sheet", {
            bold: true,
            fontSize: "13pt",
            block: true,
          })}
        </div>
        <div style={{ marginTop: "4pt" }}>
          {E("projectCodeLabel", "Project Code-")}
          {E("projectCodeValue", "", { minWidth: "20ch" })}
        </div>
      </div>
    </div>
  );
}
