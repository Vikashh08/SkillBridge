from fastapi.testclient import TestClient
import numpy as np

from app.embeddings import EmbeddingEngine, cosine_similarity
from app.main import app
from app.pipeline import (
    AnalyzeMatchRequest,
    CanonicalSkill,
    JobSkillInput,
    StudentSkillInput,
    UncertainMappingInput,
    analyze_match_pipeline,
    extract_skills_pipeline,
)


TAXONOMY = [
    CanonicalSkill(
        id="1",
        external_id="2.B.3.e",
        name="Programming",
        description="Writing software applications in Python or TypeScript.",
        aliases=["python", "typescript", "node.js"],
    ),
    CanonicalSkill(
        id="2",
        external_id="2.B.3.b",
        name="Systems Analysis",
        description="Designing REST APIs and scalable software architectures.",
        aliases=["rest api", "building rest apis", "system design"],
    ),
    CanonicalSkill(
        id="3",
        external_id="2.B.3.k",
        name="Quality Control Analysis",
        description="Automated testing and quality assurance.",
        aliases=["automated testing", "pytest", "vitest"],
    ),
]


def test_cosine_similarity_bounds():
    a = np.array([1.0, 0.0, 1.0])
    b = np.array([1.0, 0.0, 1.0])
    c = np.array([0.0, 1.0, 0.0])
    assert abs(cosine_similarity(a, b) - 1.0) < 1e-6
    assert abs(cosine_similarity(a, c) - 0.0) < 1e-6
    assert cosine_similarity(np.zeros(3), b) == 0.0


def test_skill_extraction_retains_evidence_and_requires_review():
    engine = EmbeddingEngine()
    res = extract_skills_pipeline(
        "Experienced in Python and building REST APIs for student portals.",
        TAXONOMY,
        engine,
    )
    ext_ids = {item["external_id"] for item in res["extractions"]}
    assert "2.B.3.e" in ext_ids
    assert "2.B.3.b" in ext_ids
    for item in res["extractions"]:
        assert item["review_status"] == "pending_review"
        assert len(item["evidence_span"]) > 0


def test_match_pipeline_separates_confirmed_missing_and_uncertain():
    engine = EmbeddingEngine()
    req = AnalyzeMatchRequest(
        student_text="Python software development project",
        job_text="Seeking engineer with Python, REST API design, and automated testing.",
        student_skills=[
            StudentSkillInput(
                skill_id="1",
                skill_name="Programming",
                external_id="2.B.3.e",
                proficiency="advanced",
                confirmed_by_user=True,
                evidence_text="Built campus shuttle API",
            ),
            StudentSkillInput(
                skill_id="3",
                skill_name="Quality Control Analysis",
                external_id="2.B.3.k",
                proficiency="intermediate",
                confirmed_by_user=False,
            ),
        ],
        job_skills=[
            JobSkillInput(
                skill_id="1",
                skill_name="Programming",
                external_id="2.B.3.e",
                requirement_type="required",
                importance=1.0,
            ),
            JobSkillInput(
                skill_id="2",
                skill_name="Systems Analysis",
                external_id="2.B.3.b",
                requirement_type="required",
                importance=0.9,
            ),
            JobSkillInput(
                skill_id="3",
                skill_name="Quality Control Analysis",
                external_id="2.B.3.k",
                requirement_type="preferred",
                importance=0.7,
            ),
        ],
        uncertain_mappings=[
            UncertainMappingInput(
                skill_id="3",
                skill_name="Quality Control Analysis",
                source_phrase="capstone tests",
                confidence=0.74,
            )
        ],
    )
    out = analyze_match_pipeline(req, engine)
    assert len(out["matched_required"]) == 1
    assert len(out["missing_required"]) == 1
    assert out["missing_required"][0]["status"] == "not_found_in_submitted_profile"
    assert len(out["uncertain_mappings"]) == 1
    assert out["uncertain_mappings"][0]["status"] == "review_required"
    assert 0.0 <= out["score"] <= 100.0


def test_fastapi_endpoints():
    client = TestClient(app)
    health = client.get("/health")
    assert health.status_code == 200
    assert health.json()["status"] == "ok"

    ext = client.post(
        "/extract-skills",
        json={
            "text": "Used TypeScript and Vitest for automated testing.",
            "taxonomy": [t.model_dump() for t in TAXONOMY],
        },
    )
    assert ext.status_code == 200
    assert len(ext.json()["extractions"]) >= 2

    lp = client.post(
        "/recommend-learning-path",
        json={
            "student_goals": "Backend API software engineering",
            "missing_skills": [
                {
                    "skill_id": "2",
                    "skill_name": "Systems Analysis",
                    "external_id": "2.B.3.b",
                    "demand_count": 3,
                    "target_roles": ["Junior Full-Stack Engineer"],
                }
            ],
            "resources": [
                {
                    "id": "r2",
                    "skill_id": "2",
                    "skill_name": "Systems Analysis",
                    "external_id": "2.B.3.b",
                    "title": "Advanced Microservices",
                    "provider": "SkillBridge",
                    "url": "https://example.com/adv",
                    "resource_type": "course",
                    "difficulty": "advanced",
                },
                {
                    "id": "r1",
                    "skill_id": "2",
                    "skill_name": "Systems Analysis",
                    "external_id": "2.B.3.b",
                    "title": "REST API Basics",
                    "provider": "SkillBridge",
                    "url": "https://example.com/beg",
                    "resource_type": "article",
                    "difficulty": "beginner",
                },
            ],
        },
    )
    assert lp.status_code == 200
    steps = lp.json()["steps"]
    assert len(steps) == 2
    assert steps[0]["difficulty"] == "beginner"
    assert "Junior Full-Stack Engineer" in steps[0]["why_recommended"]

    import base64

    txt_b64 = base64.b64encode(b"Built React and Python APIs").decode("ascii")
    doc_res = client.post(
        "/extract-document-text",
        json={"filename": "resume.txt", "content_base64": txt_b64},
    )
    assert doc_res.status_code == 200
    assert "Built React and Python APIs" in doc_res.json()["text"]

    rel = client.post(
        "/suggest-related-skills",
        json={
            "skill_id": "1",
            "existing_skill_ids": [],
            "taxonomy": [t.model_dump() for t in TAXONOMY],
        },
    )
    assert rel.status_code == 200
    assert len(rel.json()["suggestions"]) >= 1
