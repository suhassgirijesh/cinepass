import strieveGridLogo from "../assets/optimized/strieve-grid-logo.webp";

export default function StrieveGridBadge({ compact = false }) {
  return (
    <div className="inline-flex flex-wrap items-center justify-center gap-2.5">
      <span className="text-[10px] font-medium uppercase tracking-[0.2em] text-zinc-400">
        A Strieve Grid product
      </span>
      <span
        className={`inline-flex items-center rounded-xl border border-white/15 bg-white/95 shadow-sm ${
          compact ? "px-2.5 py-1" : "px-3 py-1.5"
        }`}
      >
        <img
          src={strieveGridLogo}
          alt="Strieve Grid"
          width={640}
          height={219}
          loading="lazy"
          decoding="async"
          className={`${compact ? "h-5" : "h-6"} w-auto object-contain`}
        />
      </span>
    </div>
  );
}
