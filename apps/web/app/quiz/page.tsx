import type { Metadata } from "next";
import { Quiz } from "@/components/quiz/Quiz";
import { nowInOslo } from "@/lib/date";
import { pageMetadata } from "@/lib/metadata";
import { loadQuizDays } from "@/lib/quiz-questions";

const DESCRIPTION = "Fem spørsmål om AaFK hver dag, laget av kampene, spillerne og sesongene i arkivet. Hvert svar har lenke til siden det står på.";

export const metadata: Metadata = pageMetadata("Dagens AaFK-quiz", DESCRIPTION, "/quiz", "website");

/** Som forsiden: dagen skifter, arkivet gjør det ikke. */
export const revalidate = 3600;

export default function QuizPage() {
  return (
    <article>
      <header className="page-intro">
        <p className="eyebrow">Nye spørsmål hver dag</p>
        <h1>Dagens quiz</h1>
        <p className="lede">
          Fem spørsmål om AaFK, laget av arkivets egne tall. Alle får de samme spørsmålene samme dag. Når du har
          svart, ser du hva arkivet sier og hvor det står.
        </p>
      </header>
      <noscript><p>Quizen trenger JavaScript for å vise om du svarte riktig.</p></noscript>
      <Quiz days={loadQuizDays(nowInOslo().date)} />
    </article>
  );
}
