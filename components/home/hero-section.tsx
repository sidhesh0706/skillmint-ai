import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { EvidencePreview } from "@/components/evidence/preview";
import styles from "./hero.module.css";

export function HeroSection() {
  return (
    <section className={styles.hero}>
      <div className="container-shell">
        <div className={styles.intro}>
          <h1>
            Turn real experience into <em>evidence-backed</em> career opportunities.
          </h1>
          <p>
            Trace your resume claims back to the work. Start with a GitHub project, compare it with a role, and see what your evidence supports.
          </p>
          <div className={styles.actions}>
            <Link href="/workspace?demo=1" className={styles.primary}>
              Try recruiter demo <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
            <Link href="/workspace" className={styles.secondary}>Import a project</Link>
          </div>
        </div>
        <EvidencePreview />
      </div>
    </section>
  );
}
