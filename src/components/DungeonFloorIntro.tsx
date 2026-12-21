import { getDungeonFloorTitle } from "../data/DungeonFloorTitles";

/** the floor title card; `title` / `subtitle` show a custom card with the same look (Phase 11 hotfix 2: 최종결전) */
export function DungeonFloorIntro({ floorId, title, subtitle }: { floorId?: string; title?: string; subtitle?: string }) {
  const floor = title ? { title, subtitle: subtitle ?? "" } : floorId ? getDungeonFloorTitle(floorId) : null;
  if (!floor) return null;
  return (
    <div className="dungeon-floor-intro" role="status" aria-label={`${floor.title} ${floor.subtitle}`}>
      <div className="dungeon-floor-intro-title">
        <span aria-hidden="true" />
        <h1>{floor.title}</h1>
        <p>&lt;{floor.subtitle}&gt;</p>
        <span aria-hidden="true" />
      </div>
    </div>
  );
}
