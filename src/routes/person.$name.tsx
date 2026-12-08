import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Shell } from "@/components/shell";
import { loadPerson } from "@/lib/media.functions";
import { usePiece } from "@/lib/store";
import type { PersonProfile } from "@/lib/types";

export const Route = createFileRoute("/person/$name")({
  component: PersonPage,
});

function PersonPage() {
  const { name } = Route.useParams();
  const follows = usePiece((s) => s.peopleFollows);
  const toggle = usePiece((s) => s.togglePerson);
  const [person, setPerson] = useState<PersonProfile | null>(null);
  const [note, setNote] = useState("Loading the public biography…");
  const [more, setMore] = useState(false);

  useEffect(() => {
    setPerson(null);
    setNote("Loading the public biography…");
    void loadPerson({ data: { name } })
      .then((row) => {
        setPerson(row);
        setNote("");
      })
      .catch((error: unknown) => setNote(error instanceof Error ? error.message : "That profile did not load."));
  }, [name]);

  const backdrop = person?.credits.find((credit) => credit.poster)?.poster || person?.photo;

  return (
    <Shell>
      <main className="pb-32">
        <section className="relative min-h-[280px]">
          {backdrop ? <img src={backdrop} alt="" className="absolute inset-0 h-full w-full object-cover opacity-40" /> : null}
          <div className="hero-fade absolute inset-0" />
          <div className="relative px-4 pt-16 md:px-10">
            <Link to="/discover" className="text-sm text-muted">
              Home
            </Link>
            {person ? (
              <div className="mt-6 flex flex-wrap items-end gap-4">
                {person.photo ? (
                  <img src={person.photo} alt="" className="h-28 w-28 rounded-full object-cover" />
                ) : (
                  <span className="grid h-28 w-28 place-items-center rounded-full bg-surface text-2xl text-fg">{person.name.slice(0, 1)}</span>
                )}
                <div className="min-w-0 flex-1">
                  <h1 className="text-4xl font-semibold text-fg">{person.name}</h1>
                  <p className="mt-1 text-sm text-muted">{person.roles}</p>
                  <button type="button" onClick={() => toggle(person.name)} className="mt-3 h-10 rounded-full bg-chip-on px-4 text-sm font-semibold text-chip-on-fg">
                    {follows.includes(person.name) ? "Following" : "Follow"}
                  </button>
                </div>
              </div>
            ) : (
              <p className="mt-8 text-sm text-muted">{note}</p>
            )}
          </div>
        </section>
        {person ? (
          <div className="grid gap-6 px-4 md:grid-cols-[280px_1fr] md:px-10">
            <div>
              <div className="rounded-2xl border border-line bg-surface p-4 text-sm">
                {person.born ? <p className="text-fg">Born <span className="text-muted">{person.born}</span></p> : null}
                {person.place ? <p className="mt-2 text-fg">Birthplace <span className="text-muted">{person.place}</span></p> : null}
                <p className="mt-2 text-fg">Credits <span className="text-muted">{person.credits.length ? `${person.credits.length} shown` : "Not listed"}</span></p>
              </div>
              <div className="mt-3 rounded-2xl border border-line bg-surface p-4">
                <h2 className="text-sm font-semibold text-fg">Biography</h2>
                <p className={`mt-2 text-sm leading-relaxed text-muted ${more ? "" : "line-clamp-6"}`}>{person.bio || "No biography came back."}</p>
                {person.bio.length > 280 ? (
                  <button type="button" onClick={() => setMore(!more)} className="mt-3 text-sm text-fg">
                    {more ? "Show less" : "Read more"}
                  </button>
                ) : null}
              </div>
            </div>
            <section>
              <h2 className="text-xl font-semibold text-fg">Filmography</h2>
              <p className="mt-1 text-xs text-faint">Titles linked to this person in the public record. Posters appear only when the catalog uses the same name.</p>
              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                {person.credits.map((credit) =>
                  credit.id ? (
                    <Link key={`${credit.name}-${credit.year}`} to="/title/$type/$id" params={{ type: credit.type, id: credit.id }} className="text-left">
                      <CreditCard credit={credit} />
                    </Link>
                  ) : (
                    <div key={`${credit.name}-${credit.year}`}>
                      <CreditCard credit={credit} />
                    </div>
                  ),
                )}
              </div>
              {!person.credits.length ? <p className="mt-4 text-sm text-muted">No filmography came back for this name.</p> : null}
            </section>
          </div>
        ) : null}
      </main>
    </Shell>
  );
}

function CreditCard({ credit }: { credit: PersonProfile["credits"][number] }) {
  return (
    <>
      {credit.poster ? (
        <img src={credit.poster} alt="" className="aspect-[2/3] w-full rounded-xl object-cover" />
      ) : (
        <span className="grid aspect-[2/3] place-items-end rounded-xl bg-surface-2 p-2 text-xs text-fg">{credit.name}</span>
      )}
      <p className="mt-1 line-clamp-2 text-sm text-fg">{credit.name}</p>
      <p className="text-xs text-muted">{[credit.year, "Movie"].filter(Boolean).join(" · ")}</p>
    </>
  );
}
