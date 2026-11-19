"use client";

import { Component, type ReactNode } from "react";

// Jaring pengaman terakhir: config simulasi yang rusak atau chunk yang gagal dimuat
// tidak boleh menjatuhkan seluruh halaman materi. Karena config tidak divalidasi lagi,
// komponen ini satu-satunya penjaga; simId dicatat supaya mudah mencari simulasi yang rusak.
type Props = { children: ReactNode; simId?: string };

export default class SimErrorBoundary extends Component<Props, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.error(`[simulasi ${this.props.simId ?? "?"}] gagal ditampilkan:`, error);
  }

  render() {
    if (this.state.failed) {
      return (
        <div
          role="status"
          className="my-6 rounded-md border border-dashed border-line p-4 text-xs text-muted"
        >
          Simulasi ini gagal ditampilkan. Muat ulang halaman, atau lanjutkan membaca materinya.
        </div>
      );
    }
    return this.props.children;
  }
}