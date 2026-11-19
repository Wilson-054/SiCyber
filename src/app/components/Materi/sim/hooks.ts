import { useEffect, useState, type RefObject } from "react";

// True begitu elemen pertama kali terlihat di layar, dan tetap true sesudahnya.
// Dipakai agar animasi pertama baru mulai saat pelajar menggulir simulasi ke layar.
// threshold 0 + margin bawah: aman untuk panel yang lebih tinggi dari layar,
// yang tidak akan pernah mencapai ambang rasio seperti 0,5.
export function useSeenOnce(ref: RefObject<HTMLElement | null>): [boolean, (seen: boolean) => void] {
  const [seen, setSeen] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || seen) return;
    if (typeof IntersectionObserver === "undefined") {
      const id = requestAnimationFrame(() => setSeen(true));
      return () => cancelAnimationFrame(id);
    }
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setSeen(true);
          io.disconnect();
        }
      },
      { threshold: 0, rootMargin: "0px 0px -15% 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [ref, seen]);

  return [seen, setSeen];
}
