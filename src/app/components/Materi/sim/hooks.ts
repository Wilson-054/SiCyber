import { useEffect, useRef, useState } from "react";

export function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

// True setelah `token` sempat digambar di keadaan awal dan boleh dianimasikan.
// Token baru berarti "mulai dari awal": nilainya false lagi pada render pertama itu,
// jadi elemen ber-key dipasang ulang di posisi awal alih-alih mundur.
export function useArrived(token: string, enabled: boolean) {
  const [done, setDone] = useState("");
  useEffect(() => {
    if (!enabled) return;
    let r2 = 0;
    const r1 = requestAnimationFrame(() => {
      r2 = requestAnimationFrame(() => setDone(token));
    });
    return () => {
      cancelAnimationFrame(r1);
      cancelAnimationFrame(r2);
    };
  }, [enabled, token]);
  return enabled && done === token;
}

// Menghitung 0..max, satu langkah tiap `ms`, begitu `run` true. Mulai ulang saat token baru.
// Dengan reduced motion langsung loncat ke keadaan akhir.
export function useTicker(token: string, run: boolean, ms: number, max: number) {
  const [st, setSt] = useState({ token: "", n: 0 });
  useEffect(() => {
    if (!run) return;
    if (prefersReducedMotion()) {
      setSt({ token, n: max });
      return;
    }
    let n = 0;
    setSt({ token, n: 0 });
    const id = setInterval(() => {
      n += 1;
      setSt({ token, n });
      if (n >= max) clearInterval(id);
    }, ms);
    return () => clearInterval(id);
  }, [token, run, ms, max]);
  return st.token === token ? st.n : 0;
}

// Hitung naik dari nilai yang sedang tampil ke `to`. Saat `to` berubah di tengah jalan,
// animasi lanjut dari angka yang sedang terlihat (tidak lagi balik ke `from`).
export function useCountUp(from: number, to: number, run: boolean, ms = 1000) {
  const [v, setV] = useState(from);
  const cur = useRef(from);
  useEffect(() => {
    if (!run || from === to || prefersReducedMotion()) {
      const end = run ? to : from;
      cur.current = end;
      setV(end);
      return;
    }
    const start = cur.current;
    let raf = 0;
    const t0 = performance.now();
    const tick = (t: number) => {
      const p = Math.min(1, (t - t0) / ms);
      const e = 1 - Math.pow(1 - p, 3);
      const next = Math.round(start + (to - start) * e);
      cur.current = next;
      setV(next);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [from, to, run, ms]);
  return v;
}
