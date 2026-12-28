from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(extra="ignore")

    database_host: str = ""
    database_secret_arn: str = ""
    database_name: str = "clm"
    storage_bucket_name: str = ""
    ai_processing_queue_url: str = ""
    bedrock_region: str = ""
    bedrock_embed_model: str = "amazon.titan-embed-text-v2:0"
    bedrock_summary_model: str = "us.amazon.nova-lite-v1:0"
    bedrock_inference_profile_arn: str = ""

settings = Settings()
