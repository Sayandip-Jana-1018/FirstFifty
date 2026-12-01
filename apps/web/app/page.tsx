import "@/motion/story/story.css";
import { Nav } from "@/motion/story/Nav";
import { StaticStory } from "@/motion/story/StaticStory";
import { StoryRoot } from "@/motion/story/StoryRoot";

/**
 * The landing page: hero v2, "The First Fifty" (docs/design/HERO-V2-PLAN.md). Every chapter's copy
 * is static HTML; the LiquidWorld, the scroll story and the 3D load after first paint.
 */
export default function Home() {
  return (
    <StoryRoot>
      <Nav />
      <StaticStory />
    </StoryRoot>
  );
}
