import strieveGridLogo from "../assets/optimized/strieve-grid-logo.webp";

export default function StrieveGridBadge({ compact = false }) {
  return (
    <div className="inline-flex flex-wrap items-center justify-center gap-2.5">
      <span className="text-[10px] font-medium uppercase tracking-[0.2em] text-zinc-400">
        A Strieve Grid product
      </span>
      <img
        src={strieveGridLogo}
        alt="Strieve Grid"
        width={640}
        height={219}
        loading="lazy"
        decoding="async"
        className={`${compact ? "h-6" : "h-8"} w-auto object-contain`}
      />
    </div>
  );
}
