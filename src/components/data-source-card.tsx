"use client";

import { Handle, Position, type Node, type NodeProps } from "@xyflow/react";
import { createContext, memo, useContext } from "react";
import { propertyNote } from "@/lib/schema/labels";
import { CARD_WIDTH, cardHeight, FOOTER_HEIGHT, HEADER_HEIGHT, ROW_HEIGHT, visibleProperties, type Side } from "@/lib/schema/layout";
import type { DataSource, Property } from "@/lib/schema/types";

export type CardNode = Node<{ dataSource: DataSource }, "dataSource">;

/** Handle used by a one-way relation arriving at a card, which has no row of its own to point to. */
export const HEADER_HANDLE = "header";
export const handleId = (propertyId: string, side: Side) => `${propertyId}:${side}`;

export const MapContext = createContext<{
  showAll: boolean;
  selectedId: string | null;
  /** Null when nothing is selected, so nothing fades. */
  related: Set<string> | null;
  /** `nodeId/handleId` to the kind of joint drawn there. */
  joints: Map<string, "dovetail" | "dowel">;
  titleOf: (id: string) => string | undefined;
}>({ showAll: true, selectedId: null, related: null, joints: new Map(), titleOf: () => undefined });

function Joints({ nodeId, propertyId }: { nodeId: string; propertyId: string }) {
  const { joints } = useContext(MapContext);
  return (["left", "right"] as const).map((side) => {
    const id = handleId(propertyId, side);
    const joint = joints.get(`${nodeId}/${id}`);
    const className = `joint joint-${side} ${joint === "dowel" ? "joint-dowel" : ""} ${joint ? "" : "joint-unused"}`;
    const position = side === "left" ? Position.Left : Position.Right;
    // Lines can start or end on any row, so each spot needs both kinds of handle.
    return [
      <Handle key={`${id}-s`} id={id} type="source" position={position} isConnectable={false} className={className} />,
      <Handle key={`${id}-t`} id={id} type="target" position={position} isConnectable={false} className="joint joint-unused" />,
    ];
  });
}

const noteColor = (p: Property) =>
  p.relation ? "text-blue-pencil" : p.rollup ? "text-red-pencil" : "text-graphite";

export const DataSourceCard = memo(function DataSourceCard({ id, data }: NodeProps<CardNode>) {
  const { dataSource } = data;
  const { showAll, selectedId, related, titleOf } = useContext(MapContext);
  const rows = visibleProperties(dataSource, showAll);
  const hidden = dataSource.properties.length - rows.length;
  const selected = selectedId === id;

  return (
    <div
      className={`relative rounded-[3px] border bg-sheet text-[13px] transition-opacity duration-150 ${
        dataSource.accessible ? "" : "border-dashed"
      } ${selected ? "border-blue-pencil ring-2 ring-blue-pencil" : "border-graphite/60"} ${
        related && !related.has(id) ? "opacity-25" : ""
      }`}
      style={{ width: CARD_WIDTH, height: cardHeight(dataSource, showAll) }}
    >
      <div className="relative border-b border-rule" style={{ height: HEADER_HEIGHT }}>
        <button
          type="button"
          aria-pressed={selected}
          className="flex h-full w-full items-center gap-2 px-3 text-left text-[17px] font-semibold"
        >
          {dataSource.emoji && <span aria-hidden>{dataSource.emoji}</span>}
          <span className="truncate">{dataSource.title}</span>
        </button>
        <Joints nodeId={id} propertyId={HEADER_HANDLE} />
      </div>
      <ul>
        {rows.map((property) => (
          <li
            key={property.id}
            className="relative flex items-center justify-between gap-3 px-3"
            style={{ height: ROW_HEIGHT }}
          >
            <span className={`truncate ${property.type === "title" ? "font-semibold" : ""}`}>{property.name}</span>
            <span className={`max-w-[60%] shrink-0 truncate ${noteColor(property)}`}>
              {propertyNote(property, titleOf)}
            </span>
            {property.relation && <Joints nodeId={id} propertyId={property.id} />}
          </li>
        ))}
      </ul>
      {(hidden > 0 || !dataSource.accessible) && (
        <p className="flex items-center px-3 text-graphite" style={{ height: FOOTER_HEIGHT }}>
          {dataSource.accessible ? `${hidden} more ${hidden === 1 ? "property" : "properties"}` : "Your token can't open this"}
        </p>
      )}
    </div>
  );
});
