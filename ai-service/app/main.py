from fastapi import FastAPI
from app.embeddings import EmbeddingEngine
from app.pipeline import (
    AnalyzeMatchRequest,
    ExtractRequest,
    LearningPathRequest,
    analyze_match_pipeline,
    extract_skills_pipeline,
    recommend_learning_path_pipeline,
)

app = FastAPI(title="SkillBridge AI Service", version="1.0.0")
engine = EmbeddingEngine()


@app.get("/health")
def health():
    return {
        "status": "ok",
        "service": "skillbridge-ai",
        "model_version": engine.model_version,
    }


@app.post("/extract-skills")
def extract_skills(payload: ExtractRequest):
    return extract_skills_pipeline(payload.text, payload.taxonomy, engine)


@app.post("/analyze-match")
def analyze_match(payload: AnalyzeMatchRequest):
    return analyze_match_pipeline(payload, engine)


@app.post("/recommend-learning-path")
def recommend_learning_path(payload: LearningPathRequest):
    return recommend_learning_path_pipeline(payload, engine)
