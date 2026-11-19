"use client";

import dynamic from "next/dynamic";
import type { ReactNode } from "react";
import SimErrorBoundary from "./sim/SimErrorBoundary";
import type { SimulationRow } from "./sim/types";
// Hanya tipe, jadi tidak menarik kode template ke chunk ini.
import type { BoundaryConfig } from "./sim/templates/BoundarySimulation";
import type { DepTreeConfig } from "./sim/templates/DepTreeSimulation";
import type { EntropyConfig } from "./sim/templates/EntropySimulation";
import type { FaultConfig } from "./sim/templates/FaultSimulation";
import type { LogConfig } from "./sim/templates/LogFileSimulation";
import type { PipelineConfig } from "./sim/templates/PipelineSimulation";

export type { SimulationRow } from "./sim/types";

/* ------------------------------------------------------------------ */
/* Router: memilih template. Tiap template dimuat sendiri-sendiri      */
/* (next/dynamic), jadi materi dengan satu simulasi tidak mengunduh    */
/* kelima template lainnya.                                            */
/*                                                                     */
/* Config tidak divalidasi lagi saat runtime. Config yang rusak akan   */
/* membuat template crash saat render, dan SimErrorBoundary menangkap  */
/* itu sehingga halaman materi tetap tampil.                           */
/* ------------------------------------------------------------------ */

const loading = () => (
  <div className="my-10 min-h-[32rem] animate-pulse rounded-md border border-line bg-surface" />
);

const Pipeline = dynamic(() => import("./sim/templates/PipelineSimulation"), { loading });
const LogFile = dynamic(() => import("./sim/templates/LogFileSimulation"), { loading });
const Entropy = dynamic(() => import("./sim/templates/EntropySimulation"), { loading });
const DepTree = dynamic(() => import("./sim/templates/DepTreeSimulation"), { loading });
const Boundary = dynamic(() => import("./sim/templates/BoundarySimulation"), { loading });
const Fault = dynamic(() => import("./sim/templates/FaultSimulation"), { loading });

// Config dipersempit ke tipe template-nya tanpa pemeriksaan runtime: kamu yang menjamin bentuknya.
const TEMPLATES: Record<string, (config: unknown) => ReactNode> = {
  pipeline: (c) => <Pipeline config={c as PipelineConfig} />,
  logfile: (c) => <LogFile config={c as LogConfig} />,
  entropy: (c) => <Entropy config={c as EntropyConfig} />,
  deptree: (c) => <DepTree config={c as DepTreeConfig} />,
  boundary: (c) => <Boundary config={c as BoundaryConfig} />,
  fault: (c) => <Fault config={c as FaultConfig} />,
};

function Notice({ children }: { children: ReactNode }) {
  return (
    <div className="my-6 rounded-md border border-dashed border-line p-4 text-xs text-muted">
      {children}
    </div>
  );
}

export default function SimulationEmbed({ sim }: { sim: SimulationRow | undefined }) {
  if (!sim) return <Notice>Simulasi tidak ditemukan.</Notice>;

  const render = Object.prototype.hasOwnProperty.call(TEMPLATES, sim.template)
    ? TEMPLATES[sim.template]
    : undefined;
  if (!render) {
    return <Notice>Simulasi ini belum bisa ditampilkan (template belum didukung).</Notice>;
  }

  return (
    <SimErrorBoundary key={sim.id} simId={sim.id}>
      {render(sim.config)}
    </SimErrorBoundary>
  );
}