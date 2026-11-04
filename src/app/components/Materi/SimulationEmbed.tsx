"use client";

import dynamic from "next/dynamic";
import type { ReactNode } from "react";
import SimErrorBoundary from "./sim/SimErrorBoundary";
import {
  validateBoundary,
  validateDepTree,
  validateEntropy,
  validateFault,
  validateLogFile,
  validatePipeline,
} from "./sim/validators";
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
/* ------------------------------------------------------------------ */

const loading = () => (
  <div className="my-10 min-h-[32rem] animate-pulse rounded-md border border-[#21262D] bg-[#161B22]" />
);

const Pipeline = dynamic(() => import("./sim/templates/PipelineSimulation"), { loading });
const LogFile = dynamic(() => import("./sim/templates/LogFileSimulation"), { loading });
const Entropy = dynamic(() => import("./sim/templates/EntropySimulation"), { loading });
const DepTree = dynamic(() => import("./sim/templates/DepTreeSimulation"), { loading });
const Boundary = dynamic(() => import("./sim/templates/BoundarySimulation"), { loading });
const Fault = dynamic(() => import("./sim/templates/FaultSimulation"), { loading });

type Entry = {
  validate: (config: unknown) => string | null;
  render: (config: unknown) => ReactNode;
};

// Setelah validate() lolos, config dipersempit ke tipe template-nya.
const TEMPLATES: Record<string, Entry> = {
  pipeline: { validate: validatePipeline, render: (c) => <Pipeline config={c as PipelineConfig} /> },
  logfile: { validate: validateLogFile, render: (c) => <LogFile config={c as LogConfig} /> },
  entropy: { validate: validateEntropy, render: (c) => <Entropy config={c as EntropyConfig} /> },
  deptree: { validate: validateDepTree, render: (c) => <DepTree config={c as DepTreeConfig} /> },
  boundary: { validate: validateBoundary, render: (c) => <Boundary config={c as BoundaryConfig} /> },
  fault: { validate: validateFault, render: (c) => <Fault config={c as FaultConfig} /> },
};

function Notice({ children }: { children: ReactNode }) {
  return (
    <div className="my-6 rounded-md border border-dashed border-[#21262D] p-4 text-xs text-[#8B949E]">
      {children}
    </div>
  );
}

export default function SimulationEmbed({ sim }: { sim: SimulationRow | undefined }) {
  if (!sim) return <Notice>Simulasi tidak ditemukan.</Notice>;

  const entry = Object.prototype.hasOwnProperty.call(TEMPLATES, sim.template)
    ? TEMPLATES[sim.template]
    : undefined;
  if (!entry) {
    return <Notice>Simulasi ini belum bisa ditampilkan (template belum didukung).</Notice>;
  }

  const problem = entry.validate(sim.config);
  if (problem) {
    // Alasan lengkap hanya untuk penulis materi, bukan untuk pelajar.
    if (process.env.NODE_ENV !== "production") {
      console.warn(`[simulasi ${sim.id}] data tidak valid: ${problem}`);
    }
    return <Notice>Simulasi ini belum bisa ditampilkan (data tidak valid).</Notice>;
  }

  return <SimErrorBoundary key={sim.id}>{entry.render(sim.config)}</SimErrorBoundary>;
}
