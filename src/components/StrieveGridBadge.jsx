import strieveGridLogo from "../assets/optimized/strieve-grid-logo.webp";
import LazyImage from "./LazyImage";

export default function StrieveGridBadge({ compact = false }) {
  return (
    <div className="inline-flex flex-wrap items-center justify-center gap-2.5">
      <span className="text-[10px] font-medium uppercase tracking-[0.2em] text-zinc-400">
        A Strieve Grid product
      </span>
      <LazyImage
        src={strieveGridLogo}
        alt="Strieve Grid"
        width={640}
        height={219}
        loading="lazy"
        decoding="async"
        wrapperClassName={`${compact ? "h-6 w-[70px]" : "h-8 w-[94px]"} shrink-0`}
        skeletonClassName="rounded"
        className="h-full w-full object-contain"
      />
    </div>
  );
}
