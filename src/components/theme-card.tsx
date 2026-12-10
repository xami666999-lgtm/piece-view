import type { skins } from "@/lib/skins";

type Skin = (typeof skins)[number];

export function ThemeCard({
  skin,
  active,
  onPreview,
  onChoose,
}: {
  skin: Skin;
  active: boolean;
  onPreview: (id: Skin["id"]) => void;
  onChoose: (id: Skin["id"]) => void;
}) {
  const shot = "shot" in skin ? skin.shot : "";
  const ink = skin.ink;
  return (
    <button
      type="button"
      onMouseEnter={() => onPreview(skin.id)}
      onFocus={() => onPreview(skin.id)}
      onClick={() => onChoose(skin.id)}
      className={`overflow-hidden rounded-2xl border text-left transition ${active ? "border-white ring-2 ring-white" : "border-white/15 hover:border-white/40"}`}
      style={{ background: ink.bg, color: ink.fg }}
    >
      <span className="relative block aspect-[16/10] overflow-hidden" style={{ background: ink.surface }}>
        {shot ? (
          <img src={shot} alt="" className="absolute inset-0 h-full w-full object-cover" />
        ) : (
          <span className="absolute inset-0 block">
            <span className="absolute inset-y-2 left-2 w-3 rounded-full" style={{ background: ink.surface2 || ink.surface, boxShadow: `inset 0 0 0 1px ${ink.line}` }} />
            <span className="absolute top-3 right-3 left-8 bottom-8 rounded-md" style={{ background: `linear-gradient(100deg, ${ink.bg}, ${ink.surface})` }} />
            <span className="absolute bottom-3 left-8 flex gap-1">
              <i className="h-6 w-4 rounded-sm" style={{ background: ink.accent }} />
              <i className="h-6 w-4 rounded-sm opacity-80" style={{ background: ink.chip }} />
              <i className="h-6 w-4 rounded-sm opacity-60" style={{ background: ink.muted }} />
            </span>
          </span>
        )}
        <span className="absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-black/70 to-transparent" />
      </span>
      <span className="block px-3 py-2.5">
        <span className="flex items-center justify-between gap-2">
          <span className="text-sm font-semibold">{skin.name}</span>
          <span className="flex gap-1" aria-hidden="true">
            <i className="h-2.5 w-2.5 rounded-full border border-white/20" style={{ background: ink.bg }} />
            <i className="h-2.5 w-2.5 rounded-full border border-white/20" style={{ background: ink.accent }} />
          </span>
        </span>
        <span className="mt-0.5 block text-[11px] leading-snug" style={{ color: ink.muted }}>
          {skin.group}. {skin.note}
        </span>
      </span>
    </button>
  );
}
