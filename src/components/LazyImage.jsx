import { useEffect, useRef, useState } from "react";

export default function LazyImage({
  src,
  alt = "",
  className = "",
  wrapperClassName = "",
  skeletonClassName = "",
  loading = "lazy",
  fetchPriority = "auto",
  decoding = "async",
  width,
  height,
  style,
  fallback = null,
}) {
  const [loadedSrc, setLoadedSrc] = useState("");
  const [failedSrc, setFailedSrc] = useState("");
  const imgRef = useRef(null);

  const isLoaded = Boolean(src) && loadedSrc === src;
  const hasError = Boolean(src) && failedSrc === src;

  useEffect(() => {
    const img = imgRef.current;
    if (src && img && img.complete && img.naturalWidth > 0) {
      queueMicrotask(() => setLoadedSrc(src));
    }
  }, [src]);

  if (!src || hasError) {
    return fallback ? (
      <div className={`relative overflow-hidden ${wrapperClassName}`}>{fallback}</div>
    ) : null;
  }

  return (
    <div className={`relative overflow-hidden ${wrapperClassName}`}>
      {!isLoaded && (
        <div
          aria-hidden="true"
          className={`cinepass-skeleton absolute inset-0 ${skeletonClassName}`}
        />
      )}
      <img
        ref={imgRef}
        src={src}
        alt={alt}
        width={width}
        height={height}
        loading={loading}
        fetchPriority={fetchPriority}
        decoding={decoding}
        style={style}
        onLoad={() => setLoadedSrc(src)}
        onError={() => setFailedSrc(src)}
        className={`transition-opacity duration-300 ${isLoaded ? "opacity-100" : "opacity-0"} ${className}`}
      />
    </div>
  );
}
