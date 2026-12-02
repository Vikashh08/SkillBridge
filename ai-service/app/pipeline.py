import base64
import io
import re
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field

from app.embeddings import EmbeddingEngine, cosine_similarity, tokenize


class CanonicalSkill(BaseModel):
    id: str
    external_id: str
    name: str
    description: str = ""
    aliases: List[str] = Field(default_factory=list)


class ExtractRequest(BaseModel):
    text: str
    taxonomy: List[CanonicalSkill]


class StudentSkillInput(BaseModel):
    skill_id: str
    skill_name: str
    external_id: str
    proficiency: str = "intermediate"
    evidence_status: str = "self_reported"
    confirmed_by_user: bool = True
    evidence_text: Optional[str] = None


class JobSkillInput(BaseModel):
    skill_id: str
    skill_name: str
    external_id: str
    requirement_type: str = "required"
    importance: float = 1.0
    expected_proficiency: str = "intermediate"
    source_phrase: Optional[str] = None


class UncertainMappingInput(BaseModel):
    skill_id: str
    skill_name: str
    source_phrase: str
    confidence: float


class AnalyzeMatchRequest(BaseModel):
    student_text: str = ""
    job_text: str = ""
    student_skills: List[StudentSkillInput] = Field(default_factory=list)
    job_skills: List[JobSkillInput] = Field(default_factory=list)
    uncertain_mappings: List[UncertainMappingInput] = Field(default_factory=list)


SENTENCE_SPLIT_RE = re.compile(r"[\n.;•|]+")


def _extract_candidate_clauses(text: str) -> List[str]:
    clauses = [c.strip() for c in SENTENCE_SPLIT_RE.split(text) if len(c.strip()) >= 3]
    return clauses if clauses else ([text.strip()] if text.strip() else [])


def extract_skills_pipeline(
    text: str,
    taxonomy: List[CanonicalSkill],
    engine: EmbeddingEngine,
    similarity_threshold: float = 0.42,
) -> Dict[str, Any]:
    """
    Extract and normalize skill phrases to O*NET concepts while retaining evidence spans.
    Every proposal defaults to review_status='pending_review' so users confirm extractions.
    """
    if not text.strip() or not taxonomy:
        return {"model_version": engine.model_version, "extractions": []}

    clauses = _extract_candidate_clauses(text)
    lower_text = text.lower()
    skill_texts = [
        f"{s.name}. {s.description} {' '.join(s.aliases)}" for s in taxonomy
    ]
    clause_vecs = engine.embed_texts(clauses)
    skill_vecs = engine.embed_texts(skill_texts)

    proposals_by_skill: Dict[str, Dict[str, Any]] = {}

    # 1. Exact & alias phrase matching with evidence span retention
    for skill in taxonomy:
        terms = [skill.name.lower()] + [a.lower() for a in skill.aliases if len(a.strip()) >= 2]
        for term in terms:
            pattern = re.compile(rf"(?<![a-z0-9]){re.escape(term)}(?![a-z0-9])", re.IGNORECASE)
            match = pattern.search(text)
            if match:
                start = max(0, match.start() - 40)
                end = min(len(text), match.end() + 40)
                conf = 0.93 if term == skill.name.lower() else 0.84
                existing = proposals_by_skill.get(skill.id)
                if not existing or conf > existing["confidence"]:
                    proposals_by_skill[skill.id] = {
                        "source_phrase": text[match.start() : match.end()],
                        "evidence_span": text[start:end].strip(),
                        "skill_id": skill.id,
                        "external_id": skill.external_id,
                        "skill_name": skill.name,
                        "confidence": round(conf, 3),
                        "review_status": "pending_review",
                    }

    # 2. Vector similarity fallback for paraphrased clauses
    for c_idx, clause in enumerate(clauses):
        c_tokens = set(tokenize(clause))
        if len(c_tokens) < 2:
            continue
        for s_idx, skill in enumerate(taxonomy):
            sim = cosine_similarity(clause_vecs[c_idx], skill_vecs[s_idx])
            if sim >= similarity_threshold:
                conf = round(min(0.89, 0.55 + sim * 0.4), 3)
                existing = proposals_by_skill.get(skill.id)
                if not existing or conf > existing["confidence"]:
                    proposals_by_skill[skill.id] = {
                        "source_phrase": clause[:100],
                        "evidence_span": clause[:160],
                        "skill_id": skill.id,
                        "external_id": skill.external_id,
                        "skill_name": skill.name,
                        "confidence": conf,
                        "review_status": "pending_review",
                    }

    extractions = sorted(
        proposals_by_skill.values(), key=lambda x: x["confidence"], reverse=True
    )
    return {
        "model_version": engine.model_version,
        "extractions": extractions,
    }


PROFICIENCY_MULTIPLIER = {
    "beginner": 0.70,
    "intermediate": 0.90,
    "advanced": 1.00,
    "expert": 1.00,
}


def analyze_match_pipeline(
    req: AnalyzeMatchRequest,
    engine: EmbeddingEngine,
    required_weight: float = 0.75,
    preferred_weight: float = 0.25,
) -> Dict[str, Any]:
    """
    Documented, explainable job-skill matching formula.
    - Confirmed student skills only count toward matched coverage.
    - Unconfirmed extractions are surfaced separately as review_required.
    - Cosine similarity provides a 20% contextual signal alongside 80% weighted O*NET requirement coverage.
    """
    confirmed = {s.skill_id: s for s in req.student_skills if s.confirmed_by_user}
    required_skills = [j for j in req.job_skills if j.requirement_type == "required"]
    preferred_skills = [j for j in req.job_skills if j.requirement_type == "preferred"]

    matched_required: List[Dict[str, Any]] = []
    missing_required: List[Dict[str, Any]] = []

    req_weight_sum = 0.0
    req_matched_sum = 0.0
    for j in required_skills:
        w = max(0.1, float(j.importance))
        req_weight_sum += w
        hit = confirmed.get(j.skill_id)
        if hit:
            prof_factor = PROFICIENCY_MULTIPLIER.get(hit.proficiency, 0.90)
            req_matched_sum += w * prof_factor
            matched_required.append(
                {
                    "skill_id": j.skill_id,
                    "skill_name": j.skill_name,
                    "external_id": j.external_id,
                    "status": "matched",
                    "evidence": hit.evidence_text
                    or f"Confirmed in profile ({hit.evidence_status})",
                    "proficiency": hit.proficiency,
                    "similarity": 1.0,
                }
            )
        else:
            missing_required.append(
                {
                    "skill_id": j.skill_id,
                    "skill_name": j.skill_name,
                    "external_id": j.external_id,
                    "status": "not_found_in_submitted_profile",
                    "note": "Not found in submitted profile data (missing evidence is not proof of missing competence).",
                }
            )

    preferred_matched: List[Dict[str, Any]] = []
    preferred_missing: List[Dict[str, Any]] = []
    pref_weight_sum = 0.0
    pref_matched_sum = 0.0
    for j in preferred_skills:
        w = max(0.1, float(j.importance))
        pref_weight_sum += w
        hit = confirmed.get(j.skill_id)
        if hit:
            pref_matched_sum += w
            preferred_matched.append(
                {
                    "skill_id": j.skill_id,
                    "skill_name": j.skill_name,
                    "external_id": j.external_id,
                    "evidence": hit.evidence_text
                    or f"Confirmed in profile ({hit.evidence_status})",
                }
            )
        else:
            preferred_missing.append(
                {
                    "skill_id": j.skill_id,
                    "skill_name": j.skill_name,
                    "external_id": j.external_id,
                }
            )

    req_cov = (req_matched_sum / req_weight_sum) if req_weight_sum > 0 else 1.0
    pref_cov = (pref_matched_sum / pref_weight_sum) if pref_weight_sum > 0 else 1.0

    # Calibrated contextual cosine similarity
    semantic_sim = (
        engine.similarity(req.student_text, req.job_text)
        if req.student_text.strip() and req.job_text.strip()
        else req_cov
    )

    structured_score = req_cov * required_weight + pref_cov * preferred_weight
    # Blend 85% structured O*NET rubric + 15% contextual semantic similarity
    blended = structured_score * 0.85 + semantic_sim * 0.15
    score = round(max(0.0, min(100.0, blended * 100.0)), 2)

    uncertain = [
        {
            "skill_id": u.skill_id,
            "skill_name": u.skill_name,
            "source_phrase": u.source_phrase,
            "confidence": u.confidence,
            "status": "review_required",
        }
        for u in req.uncertain_mappings
    ]

    next_steps: List[str] = []
    if uncertain:
        next_steps.append(
            f"Review {len(uncertain)} extracted skill mapping(s) awaiting confirmation."
        )
    if missing_required:
        names = ", ".join(m["skill_name"] for m in missing_required[:4])
        next_steps.append(
            f"Add project evidence or complete learning resources for: {names}."
        )
    if not next_steps:
        next_steps.append(
            "Strong alignment: all required O*NET skills are evidenced in your profile."
        )

    explanation = (
        f"Matched {len(matched_required)}/{len(required_skills)} required O*NET skills "
        f"(weight {int(required_weight * 100)}%) and {len(preferred_matched)}/{len(preferred_skills)} "
        f"preferred skills (weight {int(preferred_weight * 100)}%), combined with "
        f"{round(semantic_sim * 100, 1)}% profile-to-role text similarity."
    )

    return {
        "score": score,
        "model_version": engine.model_version,
        "explanation": explanation,
        "formula_details": {
            "required_weight": required_weight,
            "preferred_weight": preferred_weight,
            "required_coverage": round(req_cov, 3),
            "preferred_coverage": round(pref_cov, 3),
            "semantic_similarity": round(semantic_sim, 3),
        },
        "matched_required": matched_required,
        "missing_required": missing_required,
        "preferred_matched": preferred_matched,
        "preferred_missing": preferred_missing,
        "uncertain_mappings": uncertain,
        "recommended_next_steps": next_steps,
    }


class MissingSkillInput(BaseModel):
    skill_id: str
    skill_name: str
    external_id: str
    demand_count: int = 1
    target_roles: List[str] = Field(default_factory=list)


class LearningResourceInput(BaseModel):
    id: str
    skill_id: str
    skill_name: str
    external_id: str
    title: str
    provider: str
    url: str
    resource_type: str
    difficulty: str = "beginner"
    estimated_hours: Optional[int] = 4
    progress_status: str = "not_started"


class LearningPathRequest(BaseModel):
    student_goals: str = ""
    missing_skills: List[MissingSkillInput] = Field(default_factory=list)
    resources: List[LearningResourceInput] = Field(default_factory=list)


DIFFICULTY_ORDER = {"beginner": 1, "intermediate": 2, "advanced": 3}


def recommend_learning_path_pipeline(
    req: LearningPathRequest, engine: EmbeddingEngine
) -> Dict[str, Any]:
    """
    Phase 2 Learning Path Sequencer:
    Ranks missing skills by industry demand + alignment with student career goals,
    then orders resources from beginner -> intermediate -> advanced with explanations.
    """
    demand_by_skill = {m.skill_id: m for m in req.missing_skills}
    steps: List[Dict[str, Any]] = []

    for res in req.resources:
        meta = demand_by_skill.get(res.skill_id)
        demand = meta.demand_count if meta else 1
        goal_sim = (
            engine.similarity(req.student_goals, f"{res.skill_name} {res.title}")
            if req.student_goals.strip()
            else 0.5
        )
        priority_score = round(demand * 0.7 + goal_sim * 3.0, 3)
        reasons: List[str] = []
        if meta and meta.target_roles:
            reasons.append(f"Needed for {', '.join(meta.target_roles[:2])}")
        if demand > 1:
            reasons.append(f"Requested across {demand} published opportunities")
        if req.student_goals.strip() and goal_sim >= 0.2:
            reasons.append("Aligned with your stated career goals")
        if not reasons:
            reasons.append(f"Builds foundational {res.skill_name} competence ({res.difficulty})")

        steps.append(
            {
                **res.model_dump(),
                "priority_score": priority_score,
                "difficulty_rank": DIFFICULTY_ORDER.get(res.difficulty, 2),
                "why_recommended": "; ".join(reasons),
            }
        )

    steps.sort(key=lambda s: (s["difficulty_rank"], -s["priority_score"], s["title"]))
    for idx, step in enumerate(steps, start=1):
        step["step_number"] = idx

    return {
        "model_version": engine.model_version,
        "total_steps": len(steps),
        "steps": steps,
    }


class DocumentTextRequest(BaseModel):
    filename: str
    content_base64: str


def extract_document_text_pipeline(req: DocumentTextRequest) -> Dict[str, Any]:
    """Extract readable text from PDF, DOCX, TXT, or Markdown payloads."""
    raw = base64.b64decode(req.content_base64)
    lower = req.filename.lower()
    text = ""

    if lower.endswith(".pdf"):
        from pypdf import PdfReader

        reader = PdfReader(io.BytesIO(raw))
        pages = [page.extract_text() or "" for page in reader.pages]
        text = "\n".join(pages).strip()
    elif lower.endswith(".docx"):
        from docx import Document

        doc = Document(io.BytesIO(raw))
        parts = [p.text for p in doc.paragraphs if p.text.strip()]
        for tbl in doc.tables:
            for row in tbl.rows:
                parts.append(" | ".join(c.text.strip() for c in row.cells if c.text.strip()))
        text = "\n".join(parts).strip()
    else:
        text = raw.decode("utf-8", errors="ignore").strip()

    return {"filename": req.filename, "text": text[:30000]}


class SuggestRelatedRequest(BaseModel):
    skill_id: str
    existing_skill_ids: List[str] = Field(default_factory=list)
    taxonomy: List[CanonicalSkill]
    limit: int = 4


def suggest_related_skills_pipeline(
    req: SuggestRelatedRequest, engine: EmbeddingEngine
) -> Dict[str, Any]:
    """Suggest related O*NET skills using embedding similarity (never auto-added)."""
    target = next((s for s in req.taxonomy if s.id == req.skill_id), None)
    if not target:
        return {"suggestions": []}

    excluded = set(req.existing_skill_ids) | {req.skill_id}
    candidates = [s for s in req.taxonomy if s.id not in excluded]
    if not candidates:
        return {"suggestions": []}

    texts = [f"{target.name}. {target.description} {' '.join(target.aliases)}"] + [
        f"{c.name}. {c.description} {' '.join(c.aliases)}" for c in candidates
    ]
    vecs = engine.embed_texts(texts)
    target_vec = vecs[0]

    scored = []
    for idx, cand in enumerate(candidates, start=1):
        sim = cosine_similarity(target_vec, vecs[idx])
        scored.append(
            {
                "skill_id": cand.id,
                "external_id": cand.external_id,
                "name": cand.name,
                "similarity": round(sim, 3),
                "reason": f"Related to {target.name} in O*NET skill space",
            }
        )

    scored.sort(key=lambda x: x["similarity"], reverse=True)
    return {"suggestions": scored[: req.limit]}
