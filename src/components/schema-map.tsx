"use client";

import {
  Controls,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  useNodesState,
  useReactFlow,
  type Edge,
} from "@xyflow/react";
import { useEffect, useMemo, useState } from "react";
import { getNeighbourhood } from "@/lib/schema/graph";
import { CARD_WIDTH, cardHeight, layoutCards, lineSides, type Position } from "@/lib/schema/layout";
import type { DataSource, Relationship } from "@/lib/schema/types";
import { DataSourceCard, handleId, HEADER_HANDLE, MapContext, type CardNode } from "./data-source-card";

/** Bigger workspaces get a minimap, and the map leaves room so it doesn't cover a card. */
const MINIMAP_ABOVE = 20;
const MINIMAP_SPACE = 175;

const nodeTypes = { dataSource: DataSourceCard };

type Props = {
  /** The cards to draw, which can be fewer than the workspace holds. */
  dataSources: DataSource[];
  relationships: Relationship[];
  titleOf: (id: string) => string | undefined;
  showAll: boolean;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  /** A new object each time the map should move to a card. */
  centerOn: { id: string } | null;
};

export function SchemaMap(props: Props) {
  const { dataSources, relationships, showAll } = props;
  const [layout, setLayout] = useState<{ key: number; for: Props["dataSources"]; showAll: boolean; positions: Map<string, Position> } | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let current = true;
    // ELK is large, so it loads only when there is something to lay out.
    import("elkjs/lib/elk.bundled.js")
      .then(({ default: ELK }) => layoutCards(new ELK(), dataSources, relationships, showAll))
      .then((positions) => {
        if (!current) return;
        setFailed(false);
        setLayout((previous) => ({ key: (previous?.key ?? 0) + 1, for: dataSources, showAll, positions }));
      })
      .catch(() => current && setFailed(true));
    return () => {
      current = false;
    };
  }, [dataSources, relationships, showAll]);

  if (failed) return <p className="p-6">Couldn&apos;t arrange the map. Reload the page to try again.</p>;
  if (!layout) return <p className="p-6 text-graphite">Arranging databases…</p>;

  // Draw what was laid out, so cards never appear without a position while a new layout runs.
  return (
    <ReactFlowProvider key={layout.key}>
      <Canvas {...props} dataSources={layout.for} showAll={layout.showAll} positions={layout.positions} />
    </ReactFlowProvider>
  );
}

function Canvas({
  dataSources, relationships, titleOf, showAll, selectedId, onSelect, centerOn, positions,
}: Props & { positions: Map<string, Position> }) {
  const [nodes, , onNodesChange] = useNodesState<CardNode>(
    dataSources.map((dataSource) => ({
      id: dataSource.id,
      type: "dataSource",
      position: positions.get(dataSource.id) ?? { x: 0, y: 0 },
      width: CARD_WIDTH,
      height: cardHeight(dataSource, showAll),
      data: { dataSource },
    })),
  );
  const { fitView } = useReactFlow();

  useEffect(() => {
    if (!centerOn) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    void fitView({ nodes: [{ id: centerOn.id }], maxZoom: 1, duration: still ? 0 : 350 });
  }, [centerOn, fitView]);

  const { edges, joints } = useMemo(() => {
    const x = new Map(nodes.map((n) => [n.id, n.position.x]));
    const joints = new Map<string, "dovetail" | "dowel">();
    const edges: Edge[] = [];
    for (const r of relationships) {
      const sourceX = x.get(r.sourceId);
      const targetX = x.get(r.targetId);
      if (sourceX === undefined || targetX === undefined) continue;
      const [sourceSide, targetSide] = lineSides(sourceX, targetX);
      const sourceHandle = handleId(r.sourcePropertyId, sourceSide);
      const targetHandle = handleId(r.targetPropertyId ?? HEADER_HANDLE, targetSide);
      const joint = r.targetPropertyId ? "dovetail" : "dowel";
      joints.set(`${r.sourceId}/${sourceHandle}`, joint);
      joints.set(`${r.targetId}/${targetHandle}`, joint);
      const active = selectedId === null || r.sourceId === selectedId || r.targetId === selectedId;
      edges.push({
        id: r.id,
        source: r.sourceId,
        target: r.targetId,
        sourceHandle,
        targetHandle,
        ariaLabel: `Relation between ${titleOf(r.sourceId)} and ${titleOf(r.targetId)}`,
        style: { strokeWidth: selectedId !== null && active ? 2.5 : 1.5, opacity: active ? 1 : 0.12 },
      });
    }
    return { edges, joints };
  }, [nodes, relationships, selectedId, titleOf]);

  const context = useMemo(
    () => ({
      showAll, selectedId, joints, titleOf,
      related: selectedId === null ? null : getNeighbourhood(selectedId, relationships),
    }),
    [showAll, selectedId, joints, titleOf, relationships],
  );

  return (
    <MapContext value={context}>
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        onNodesChange={onNodesChange}
        onNodeClick={(_, node) => onSelect(node.id)}
        onPaneClick={() => onSelect(null)}
        nodesConnectable={false}
        nodesFocusable={false}
        edgesFocusable={false}
        elementsSelectable={false}
        deleteKeyCode={null}
        fitView
        fitViewOptions={{
          padding: { top: 32, x: 32, bottom: dataSources.length > MINIMAP_ABOVE ? MINIMAP_SPACE : 32 },
        }}
        minZoom={0.05}
        onlyRenderVisibleElements={dataSources.length > 100}
        aria-label="Schema map"
      >
        <Controls showInteractive={false} />
        {dataSources.length > MINIMAP_ABOVE && <MiniMap pannable zoomable className="hidden md:block" />}
      </ReactFlow>
    </MapContext>
  );
}
