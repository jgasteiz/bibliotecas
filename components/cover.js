"use client";

import { useState } from "react";

export function Cover({ src, title }) {
  const [failed, setFailed] = useState(!src);
  if (failed) {
    return <span className="cover-fallback" aria-hidden="true">Sin cubierta</span>;
  }
  return (
    <img
      className="cover"
      src={src}
      alt={`Cubierta de ${title}`}
      onError={() => setFailed(true)}
    />
  );
}
