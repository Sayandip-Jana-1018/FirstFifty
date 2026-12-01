import { cx } from "@firstfifty/glass-web";
import { Icon } from "./icons";
import "./product.css";

/** One skill the role asks for that isn't in the user's facts yet: an invitation, not a verdict. */
export function SkillChip({ skill, className }: { skill: string; className?: string }) {
  return (
    <span
      className={cx("ff-glass", "ffp-skill", className)}
      data-material="clear"
      data-radius="pill"
      data-elevation="flat"
    >
      <Icon name="plus" />
      {skill}
    </span>
  );
}

/** "3 skills to add": kind words for the gaps (BRAND.md, voice). */
export function SkillsToAdd({ skills, className }: { skills: string[]; className?: string }) {
  if (skills.length === 0) return null;
  const n = skills.length;
  return (
    <div className={cx("ffp-skills", className)}>
      <p className="ffp-skills__title">
        <Icon name="spark" />
        {n} {n === 1 ? "skill" : "skills"} to add
      </p>
      <ul className="ffp-skills__list">
        {skills.map((s) => (
          <li key={s}>
            <SkillChip skill={s} />
          </li>
        ))}
      </ul>
    </div>
  );
}
