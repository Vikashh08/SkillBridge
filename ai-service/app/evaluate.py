"""
Offline evaluation harness for SkillBridge AI skill extraction & O*NET taxonomy mapping.
Uses manually labeled holdout examples separate from tuning fixtures.
Run: python -m app.evaluate
"""
import time
from typing import Dict, List, Set

from app.embeddings import EmbeddingEngine
from app.pipeline import CanonicalSkill, extract_skills_pipeline


EVAL_TAXONOMY = [
    CanonicalSkill(
        id="s1",
        external_id="2.B.3.e",
        name="Programming",
        description="Writing computer programs for application backends and automation.",
        aliases=["typescript", "python", "node.js", "coding"],
    ),
    CanonicalSkill(
        id="s2",
        external_id="2.B.3.b",
        name="Systems Analysis",
        description="Determining how a system should work and designing REST APIs.",
        aliases=["rest api", "restful services", "system design", "api design"],
    ),
    CanonicalSkill(
        id="s3",
        external_id="2.B.3.k",
        name="Quality Control Analysis",
        description="Conducting tests and inspections to evaluate quality or performance.",
        aliases=["automated testing", "unit testing", "pytest", "vitest"],
    ),
    CanonicalSkill(
        id="s4",
        external_id="4.A.2.a.4",
        name="Analyzing Data or Information",
        description="Data modeling, SQL queries, and exploratory data analysis.",
        aliases=["sql", "postgresql", "data analysis", "analytics"],
    ),
    CanonicalSkill(
        id="s5",
        external_id="2.C.9.a",
        name="Security & Access Control",
        description="Authentication, authorization, RBAC, and OAuth 2.0 / OIDC.",
        aliases=["oauth 2.0", "oidc", "rbac", "cybersecurity"],
    ),
]

LABELED_EXAMPLES: List[Dict[str, object]] = [
    {
        "text": "Built REST API backends using TypeScript and Node.js with PostgreSQL schemas and automated testing.",
        "expected": {"2.B.3.e", "2.B.3.b", "4.A.2.a.4", "2.B.3.k"},
    },
    {
        "text": "Implemented OAuth 2.0 and RBAC authorization middleware alongside unit testing in Python.",
        "expected": {"2.C.9.a", "2.B.3.k", "2.B.3.e"},
    },
    {
        "text": "Performed SQL query optimization and exploratory data analysis for transit ridership.",
        "expected": {"4.A.2.a.4"},
    },
]


def evaluate() -> Dict[str, float]:
    engine = EmbeddingEngine()
    tp = 0
    fp = 0
    fn = 0
    t0 = time.perf_counter()

    for ex in LABELED_EXAMPLES:
        result = extract_skills_pipeline(str(ex["text"]), EVAL_TAXONOMY, engine)
        predicted: Set[str] = {item["external_id"] for item in result["extractions"]}
        expected: Set[str] = set(ex["expected"])  # type: ignore[arg-type]
        tp += len(predicted & expected)
        fp += len(predicted - expected)
        fn += len(expected - predicted)

    elapsed_ms = (time.perf_counter() - t0) * 1000.0
    precision = tp / (tp + fp) if (tp + fp) else 0.0
    recall = tp / (tp + fn) if (tp + fn) else 0.0
    f1 = (2 * precision * recall / (precision + recall)) if (precision + recall) else 0.0

    metrics = {
        "precision": round(precision, 4),
        "recall": round(recall, 4),
        "f1": round(f1, 4),
        "total_latency_ms": round(elapsed_ms, 2),
    }
    print("SkillBridge AI Evaluation Metrics:", metrics)
    return metrics


if __name__ == "__main__":
    evaluate()
