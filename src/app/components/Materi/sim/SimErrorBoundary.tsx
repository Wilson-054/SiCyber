"use client";

import { Component, type ReactNode } from "react";

// Jaring pengaman terakhir: data simulasi yang rusak di dalam (bukan di struktur luar)
// atau chunk yang gagal dimuat tidak boleh menjatuhkan seluruh halaman materi.
export default class SimErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.error("[simulasi] gagal ditampilkan:", error);
  }

  render() {
    if (this.state.failed) {
      return (
        <div
          role="status"
          className="my-6 rounded-md border border-dashed border-[#21262D] p-4 text-xs text-[#8B949E]"
        >
          Simulasi ini gagal ditampilkan. Muat ulang halaman, atau lanjutkan membaca materinya.
        </div>
      );
    }
    return this.props.children;
  }
}
