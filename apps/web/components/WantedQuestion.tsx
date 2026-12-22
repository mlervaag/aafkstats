import Link from "next/link";
import { ContributionButton } from "@/components/ContributionButton";
import { ShareButton } from "@/components/ShareButton";
import type { WantedAsk } from "@/lib/wanted";
import styles from "./WantedQuestion.module.css";

/** Ett spørsmål arkivet ikke kan svare på, med skjemaet ferdig utfylt. */
export function WantedQuestion({ ask }: { ask: WantedAsk }) {
  return (
    <>
      <p className={styles.question}><Link href={`/etterlyst/${ask.id}`}>{ask.question}</Link></p>
      <p className={styles.context}>{ask.context}</p>
      <div className={styles.actions}>
        <ContributionButton
          scope={ask.scope}
          targetId={ask.targetId}
          title={ask.formTitle}
          kind="missing"
          variant="inline"
          prompt={`${ask.question} ${ask.group === "trenerbytte" ? ask.context : ""}`.trim()}
          label="Jeg vet svaret"
        />
        <ShareButton path={`/etterlyst/${ask.id}`} title={ask.question} text={ask.context} />
        <Link href={ask.href}>{ask.group === "trenerbytte" ? "Se trenerne" : "Se kampen"}</Link>
      </div>
    </>
  );
}
