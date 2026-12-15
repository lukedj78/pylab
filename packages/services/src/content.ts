import { type ContentLoader, type Curriculum, createContentLoader, createCurriculum } from "@pylab/curriculum";
import { contentRepository, type Db, getDb } from "@pylab/db";

/**
 * Where the services get the curriculum: the published release in the database, loaded once per server instance and
 * kept in memory (@pylab/curriculum `createContentLoader`: at most one cheap query for the release number every 30
 * seconds, a full read only when it changes). A request never holds a query for content. Tests that need no database
 * pass `curriculum` and the services read that.
 */
export type ContentOptions = { db?: Db; curriculum?: Curriculum };

const loaders = new WeakMap<Db, ContentLoader>();

function loaderFor(db: Db): ContentLoader {
  let loader = loaders.get(db);
  if (!loader) {
    loader = createContentLoader(
      {
        latestRelease: () => contentRepository.latestRelease(db),
        loadPublished: () => contentRepository.loadPublished(db),
      },
      { onError: (error) => console.error("curriculum: keeping the release in memory, the refresh failed", error) },
    );
    loaders.set(db, loader);
  }
  return loader;
}

/** The published curriculum for this request: the one passed in, or the current release of the database. */
export async function loadCurriculum(options: ContentOptions = {}): Promise<Curriculum> {
  if (options.curriculum) return options.curriculum;
  return createCurriculum(await loaderFor(options.db ?? getDb()).get());
}

/** Ask the next `loadCurriculum` on this database to look for a newer release at once (after a publish). */
export function expireCurriculum(db: Db = getDb()): void {
  loaders.get(db)?.expire();
}
